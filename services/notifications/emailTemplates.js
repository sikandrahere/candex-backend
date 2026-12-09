import env from '../../config/env.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBrandHeader(badgeText = 'Candex Notification') {
  const logoHtml = env.emailLogoUrl
    ? `<img src="${escapeHtml(env.emailLogoUrl)}" alt="Candex" width="130" style="display:block;border:0;outline:none;max-height:38px;width:auto;" />`
    : `<table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#4f46e5,#14b8a6);text-align:center;vertical-align:middle;color:#ffffff;font-family:Arial,sans-serif;font-weight:800;font-size:18px;">C</td>
          <td style="padding-left:10px;color:#ffffff;font-family:Arial,sans-serif;font-weight:800;font-size:20px;letter-spacing:-0.4px;">Candex</td>
        </tr>
      </table>`;

  return `
    <tr>
      <td style="background:#0f172a;padding:24px 28px;border-radius:16px 16px 0 0;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td align="left" style="vertical-align:middle;">${logoHtml}</td>
            <td align="right" style="vertical-align:middle;">
              <span style="display:inline-block;background:rgba(79,70,229,0.22);border:1px solid rgba(129,140,248,0.35);color:#c7d2fe;font-family:Arial,sans-serif;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;">
                ${escapeHtml(badgeText)}
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

export function renderEmailLayout({
  preheader = '',
  badgeText = 'Candex',
  title = '',
  bodyHtml = '',
  footerNote = 'You received this email from your Candex workspace.',
}) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
          ${renderBrandHeader(badgeText)}
          <tr>
            <td style="padding:28px;">
              ${title ? `<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:800;color:#0f172a;">${escapeHtml(title)}</h1>` : ''}
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;border-radius:0 0 16px 16px;">
              <p style="margin:0 0 4px;font-size:12px;color:#64748b;">${escapeHtml(footerNote)}</p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">© ${new Date().getFullYear()} Candex • AI Job Discovery &amp; ATS Resume Studio</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildPasswordResetEmail({ name, resetUrl, expiresMinutes = 30 }) {
  const safeUrl = escapeHtml(resetUrl);
  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
      Hi <strong>${escapeHtml(name || 'there')}</strong>,
    </p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
      We received a request to reset the password for your <strong>Candex</strong> account. Click the button below to choose a new password. This link stays valid for <strong>${expiresMinutes} minutes</strong>.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">
      <tr>
        <td style="border-radius:10px;background:#4f46e5;">
          <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">
            Reset Password &rarr;
          </a>
        </td>
      </tr>
    </table>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:16px;">
      <p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;">
        Or copy this link into your browser
      </p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#4f46e5;">
        <a href="${safeUrl}" style="color:#4f46e5;text-decoration:underline;">${safeUrl}</a>
      </p>
    </div>
    <p style="margin:0;font-size:12px;color:#64748b;">
      If you didn&apos;t request a password reset, you can safely ignore this email.
    </p>
  `;

  return renderEmailLayout({
    preheader: 'Reset your Candex password (valid for 30 minutes)',
    badgeText: 'Security',
    title: 'Reset your password',
    bodyHtml,
    footerNote: 'Sent securely by Candex Account Security.',
  });
}

export function buildJobMatchAlertEmail({
  userName,
  matchScore,
  title,
  company,
  location,
  workMode,
  sourceName,
  matchedSkills = [],
  missingSkills = [],
  applyUrl = '',
  dashboardUrl = env.clientUrl,
}) {
  const scoreColor = matchScore >= 85 ? '#0d9488' : '#4f46e5';
  const matchedBadges = matchedSkills
    .slice(0, 6)
    .map(
      (s) =>
        `<span style="display:inline-block;margin:2px 4px 2px 0;padding:4px 9px;border-radius:6px;background:#ccfbf1;color:#115e59;font-size:11px;font-weight:700;">&#10003; ${escapeHtml(s)}</span>`
    )
    .join('');

  const missingBadges = missingSkills
    .slice(0, 4)
    .map(
      (s) =>
        `<span style="display:inline-block;margin:2px 4px 2px 0;padding:4px 9px;border-radius:6px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:600;">Gap: ${escapeHtml(s)}</span>`
    )
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;color:#334155;">
      Hi <strong>${escapeHtml(userName || 'there')}</strong>, Candex spotted a new high-fit opportunity matching your profile:
    </p>
    <div style="border:1px solid #e2e8f0;border-radius:12px;padding:18px;background:#f8fafc;margin-bottom:18px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="vertical-align:top;">
            <p style="margin:0 0 4px;font-size:17px;font-weight:800;color:#0f172a;">${escapeHtml(title)}</p>
            <p style="margin:0;font-size:13px;color:#475569;">
              <strong>${escapeHtml(company)}</strong> &bull; ${escapeHtml(location)}${workMode ? ` (${escapeHtml(workMode)})` : ''}
            </p>
            ${sourceName ? `<p style="margin:4px 0 0;font-size:11px;color:#64748b;">Source: ${escapeHtml(sourceName)}</p>` : ''}
          </td>
          <td align="right" style="vertical-align:top;">
            <span style="display:inline-block;background:${scoreColor};color:#ffffff;font-size:13px;font-weight:800;padding:6px 12px;border-radius:999px;">
              ${Number(matchScore)}% Match
            </span>
          </td>
        </tr>
      </table>
      ${matchedBadges ? `<div style="margin-top:12px;">${matchedBadges}</div>` : ''}
      ${missingBadges ? `<div style="margin-top:6px;">${missingBadges}</div>` : ''}
    </div>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td style="border-radius:10px;background:#4f46e5;">
          <a href="${escapeHtml(`${dashboardUrl}/jobs`)}" target="_blank" style="display:inline-block;padding:11px 20px;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">
            Open in Candex &amp; Tailor Resume &rarr;
          </a>
        </td>
        ${
          applyUrl
            ? `<td style="padding-left:10px;">
                <a href="${escapeHtml(applyUrl)}" target="_blank" style="display:inline-block;padding:11px 18px;font-size:13px;font-weight:700;color:#0f172a;background:#e2e8f0;border-radius:10px;text-decoration:none;">
                  Direct Apply Link
                </a>
              </td>`
            : ''
        }
      </tr>
    </table>
  `;

  return renderEmailLayout({
    preheader: `${matchScore}% Match: ${title} at ${company}`,
    badgeText: `${matchScore}% Match`,
    title: 'New High-Match Job Found',
    bodyHtml,
    footerNote: 'You can adjust your minimum alert score anytime in Candex Settings.',
  });
}
