import UserJobMatch from '../../models/UserJobMatch.js';
import TailoredResume from '../../models/TailoredResume.js';
import AppError from '../../utils/AppError.js';
import { generateStructuredJson } from '../../services/ai/aiRouter.js';
import { downloadBuffer } from '../../config/storage.js';
import { renderResumePdfBuffer } from '../../services/resume/pdfGenerator.js';
import { isSmtpConfigured, sendEmailAlert } from '../../services/notifications/alertService.js';

export async function updateTrackerMatch(req, res, next) {
  try {
    const { trackerStatus, notes } = req.body;
    const match = await UserJobMatch.findOne({
      _id: req.params.matchId,
      userId: req.user._id,
    });
    if (!match) return next(new AppError('Match item not found.', 404));

    if (trackerStatus) {
      match.trackerStatus = trackerStatus;
      if (trackerStatus === 'applied' && !match.appliedAt) {
        match.appliedAt = new Date();
      }
    }
    if (notes !== undefined) match.notes = String(notes);

    await match.save();
    return res.json({ success: true, match });
  } catch (err) {
    return next(err);
  }
}

export async function generateOutreach(req, res, next) {
  try {
    const match = await UserJobMatch.findOne({
      _id: req.params.matchId,
      userId: req.user._id,
    })
      .populate('jobId')
      .populate('masterResumeId', 'parsedProfile');

    if (!match || !match.jobId) return next(new AppError('Job match not found.', 404));

    const job = match.jobId;
    const candidateName = match.masterResumeId?.parsedProfile?.fullName || req.user.name;
    const topSkills = (match.matchedSkills || []).slice(0, 4).join(', ');

    const aiRes = await generateStructuredJson({
      user: req.user,
      systemPrompt: 'Write concise, personalized job application outreach copy. Return JSON only.',
      userPrompt: JSON.stringify({
        candidateName,
        topSkills,
        jobTitle: job.title,
        company: job.company,
        hrName: job.aiExtracted?.contacts?.hrName || '',
        expectedSchema: {
          coldEmailSubject: 'string',
          coldEmailBody: 'string',
          linkedinNote: 'string (max 280 chars)',
        },
      }),
    });

    const fallback = {
      coldEmailSubject: `Application for ${job.title} — ${candidateName}`,
      coldEmailBody: `Hi ${job.aiExtracted?.contacts?.hrName || 'Hiring Team'},\n\nI noticed the ${job.title} opening at ${job.company}. With strong hands-on experience in ${topSkills || 'full-stack development'}, I would love to share my tailored resume for this role.\n\nBest regards,\n${candidateName}`,
      linkedinNote: `Hi ${job.aiExtracted?.contacts?.hrName || 'there'}, I applied for the ${job.title} role at ${job.company} and would love to connect!`,
    };

    return res.json({
      success: true,
      outreach: aiRes.ok && aiRes.data ? aiRes.data : fallback,
    });
  } catch (err) {
    return next(err);
  }
}

export async function sendApplicationEmail(req, res, next) {
  try {
    const { toEmail, subject, body, attachTailoredResume = true } = req.body;
    if (!toEmail || !subject || !body) {
      return next(new AppError('Recipient email, subject, and body are required.', 400));
    }

    const match = await UserJobMatch.findOne({
      _id: req.params.matchId,
      userId: req.user._id,
    }).populate('jobId');
    if (!match) return next(new AppError('Job match not found.', 404));

    if (!isSmtpConfigured()) {
      return next(
        new AppError(
          'SMTP is not configured on the server yet (set SMTP_HOST, SMTP_USER, SMTP_PASS in .env).',
          400
        )
      );
    }

    const attachments = [];
    if (attachTailoredResume && match.tailoredResumeId) {
      const tailored = await TailoredResume.findById(match.tailoredResumeId);
      if (tailored) {
        let pdfBuffer = tailored.pdfStorageKey
          ? await downloadBuffer(tailored.pdfStorageKey, tailored.storageDriver).catch(() => null)
          : null;
        if (!pdfBuffer) {
          pdfBuffer = await renderResumePdfBuffer(tailored.tailoredProfile, tailored.templateId);
        }
        attachments.push({
          filename: `${(req.user.name || 'Candidate').replace(/\s+/g, '_')}_Resume.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        });
      }
    }

    const sent = await sendEmailAlert({
      to: String(toEmail).trim(),
      subject: String(subject).trim(),
      text: String(body),
      replyTo: req.user.email,
      attachments,
    });

    if (!sent) {
      return next(new AppError('Failed to send application email via SMTP.', 502));
    }

    match.trackerStatus = 'applied';
    match.appliedAt = new Date();
    await match.save();

    return res.json({
      success: true,
      message: 'Application email sent and marked as Applied!',
      match,
    });
  } catch (err) {
    return next(err);
  }
}
