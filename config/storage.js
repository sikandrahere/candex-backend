import fs from 'fs/promises';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import env from './env.js';

let s3Client = null;

if (env.storageDriver === 'cloudinary' && env.cloudinary.cloudName) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

if (env.storageDriver === 's3' && env.s3.bucket) {
  s3Client = new S3Client({
    region: env.s3.region,
    ...(env.s3.endpoint ? { endpoint: env.s3.endpoint, forcePathStyle: true } : {}),
    credentials: {
      accessKeyId: env.s3.accessKeyId,
      secretAccessKey: env.s3.secretAccessKey,
    },
  });
}

async function ensureLocalDir(key) {
  const fullPath = path.resolve(process.cwd(), env.localUploadDir, key);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  return fullPath;
}

export async function uploadBuffer({ buffer, key, contentType }) {
  if (env.storageDriver === 'cloudinary' && env.cloudinary.cloudName) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'raw',
          public_id: key.replace(/\.[^/.]+$/, ''),
          format: path.extname(key).replace('.', '') || undefined,
        },
        (error, res) => (error ? reject(error) : resolve(res))
      );
      stream.end(buffer);
    });
    return { driver: 'cloudinary', key: result.public_id, url: result.secure_url };
  }

  if (env.storageDriver === 's3' && s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: env.s3.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );
    const url = env.s3.endpoint
      ? `${env.s3.endpoint.replace(/\/$/, '')}/${env.s3.bucket}/${key}`
      : `https://${env.s3.bucket}.s3.${env.s3.region}.amazonaws.com/${key}`;
    return { driver: 's3', key, url };
  }

  const fullPath = await ensureLocalDir(key);
  await fs.writeFile(fullPath, buffer);
  return { driver: 'local', key, url: `/uploads/${key.replace(/\\/g, '/')}` };
}

export async function downloadBuffer(key, driver = env.storageDriver) {
  if (driver === 's3' && s3Client) {
    const res = await s3Client.send(new GetObjectCommand({ Bucket: env.s3.bucket, Key: key }));
    const chunks = [];
    for await (const chunk of res.Body) chunks.push(chunk);
    return Buffer.concat(chunks);
  }
  if (driver === 'local') {
    const fullPath = path.resolve(process.cwd(), env.localUploadDir, key);
    return fs.readFile(fullPath);
  }
  const url = cloudinary.url(key, { resource_type: 'raw', secure: true });
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to fetch file from storage: ${resp.status}`);
  return Buffer.from(await resp.arrayBuffer());
}

export async function deleteStoredFile(key, driver = env.storageDriver) {
  if (!key) return;
  if (driver === 's3' && s3Client) {
    await s3Client.send(new DeleteObjectCommand({ Bucket: env.s3.bucket, Key: key }));
  } else if (driver === 'cloudinary' && env.cloudinary.cloudName) {
    await cloudinary.uploader.destroy(key, { resource_type: 'raw' });
  } else {
    const fullPath = path.resolve(process.cwd(), env.localUploadDir, key);
    await fs.unlink(fullPath).catch(() => {});
  }
}
