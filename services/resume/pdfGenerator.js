import PDFDocument from 'pdfkit';

const TEMPLATE_STYLES = {
  ats_classic: {
    accent: '#111827',
    headingFont: 'Helvetica-Bold',
    bodyFont: 'Helvetica',
    headerAlign: 'left',
  },
  modern_minimal: {
    accent: '#1d4ed8',
    headingFont: 'Helvetica-Bold',
    bodyFont: 'Helvetica',
    headerAlign: 'left',
  },
  executive: {
    accent: '#0f172a',
    headingFont: 'Times-Bold',
    bodyFont: 'Times-Roman',
    headerAlign: 'center',
  },
};

function drawSectionHeader(doc, title, style) {
  doc.moveDown(0.6);
  doc
    .font(style.headingFont)
    .fontSize(11)
    .fillColor(style.accent)
    .text(title.toUpperCase());
  const y = doc.y + 2;
  doc
    .moveTo(doc.page.margins.left, y)
    .lineTo(doc.page.width - doc.page.margins.right, y)
    .lineWidth(0.75)
    .strokeColor(style.accent)
    .stroke();
  doc.moveDown(0.4);
}

export async function renderResumePdfBuffer(profile, templateId = 'ats_classic') {
  const style = TEMPLATE_STYLES[templateId] || TEMPLATE_STYLES.ats_classic;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc
      .font(style.headingFont)
      .fontSize(18)
      .fillColor(style.accent)
      .text(profile.fullName || 'Candidate Resume', { align: style.headerAlign });

    if (profile.headline) {
      doc
        .font(style.bodyFont)
        .fontSize(10.5)
        .fillColor('#374151')
        .text(profile.headline, { align: style.headerAlign });
    }

    const contactLine = [profile.email, profile.phone, profile.location, ...(profile.links || []).slice(0, 2)]
      .filter(Boolean)
      .join('  |  ');
    if (contactLine) {
      doc
        .moveDown(0.2)
        .font(style.bodyFont)
        .fontSize(9)
        .fillColor('#4b5563')
        .text(contactLine, { align: style.headerAlign });
    }

    // Summary
    if (profile.summary) {
      drawSectionHeader(doc, 'Professional Summary', style);
      doc.font(style.bodyFont).fontSize(9.8).fillColor('#111827').text(profile.summary, {
        lineGap: 2,
      });
    }

    // Skills
    if ((profile.skills || []).length) {
      drawSectionHeader(doc, 'Technical Skills', style);
      doc
        .font(style.bodyFont)
        .fontSize(9.5)
        .fillColor('#111827')
        .text(profile.skills.join(' • '), { lineGap: 2 });
    }

    // Experience
    if ((profile.experience || []).length) {
      drawSectionHeader(doc, 'Experience', style);
      for (const exp of profile.experience) {
        doc
          .font(style.headingFont)
          .fontSize(10.2)
          .fillColor('#111827')
          .text(`${exp.title || 'Role'} — ${exp.company || 'Company'}`);
        const meta = [exp.location, `${exp.startDate || ''} - ${exp.endDate || 'Present'}`]
          .filter(Boolean)
          .join(' | ');
        if (meta) {
          doc.font(style.bodyFont).fontSize(8.8).fillColor('#6b7280').text(meta);
        }
        for (const bullet of exp.bullets || []) {
          doc
            .font(style.bodyFont)
            .fontSize(9.5)
            .fillColor('#1f2937')
            .text(`• ${bullet}`, { indent: 10, lineGap: 1.5 });
        }
        doc.moveDown(0.35);
      }
    }

    // Projects
    if ((profile.projects || []).length) {
      drawSectionHeader(doc, 'Key Projects', style);
      for (const proj of profile.projects) {
        const title = proj.techStack?.length
          ? `${proj.name} (${proj.techStack.join(', ')})`
          : proj.name;
        doc.font(style.headingFont).fontSize(10).fillColor('#111827').text(title || 'Project');
        for (const bullet of proj.bullets || []) {
          doc
            .font(style.bodyFont)
            .fontSize(9.4)
            .fillColor('#1f2937')
            .text(`• ${bullet}`, { indent: 10, lineGap: 1.5 });
        }
        doc.moveDown(0.25);
      }
    }

    // Education
    if ((profile.education || []).length) {
      drawSectionHeader(doc, 'Education', style);
      for (const edu of profile.education) {
        const line = [edu.degree, edu.institution, edu.year, edu.score].filter(Boolean).join(' — ');
        doc.font(style.bodyFont).fontSize(9.5).fillColor('#111827').text(line);
      }
    }

    doc.end();
  });
}
