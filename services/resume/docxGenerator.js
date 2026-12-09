import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

function sectionHeading(title) {
  return new Paragraph({
    text: title.toUpperCase(),
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
  });
}

export async function renderResumeDocxBuffer(profile) {
  const children = [
    new Paragraph({
      children: [
        new TextRun({
          text: profile.fullName || 'Candidate Resume',
          bold: true,
          size: 32,
        }),
      ],
      spacing: { after: 60 },
    }),
  ];

  if (profile.headline) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: profile.headline, italics: true, size: 22 })],
        spacing: { after: 60 },
      })
    );
  }

  const contactLine = [profile.email, profile.phone, profile.location, ...(profile.links || []).slice(0, 2)]
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: contactLine, size: 18, color: '555555' })],
        spacing: { after: 140 },
      })
    );
  }

  if (profile.summary) {
    children.push(sectionHeading('Professional Summary'));
    children.push(new Paragraph({ text: profile.summary, spacing: { after: 120 } }));
  }

  if ((profile.skills || []).length) {
    children.push(sectionHeading('Technical Skills'));
    children.push(new Paragraph({ text: profile.skills.join(' • '), spacing: { after: 120 } }));
  }

  if ((profile.experience || []).length) {
    children.push(sectionHeading('Experience'));
    for (const exp of profile.experience) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${exp.title || 'Role'} — ${exp.company || 'Company'}`, bold: true }),
            new TextRun({
              text: ` (${exp.startDate || ''} - ${exp.endDate || 'Present'})`,
              color: '666666',
            }),
          ],
          spacing: { before: 120, after: 40 },
        })
      );
      for (const bullet of exp.bullets || []) {
        children.push(
          new Paragraph({
            text: bullet,
            bullet: { level: 0 },
            spacing: { after: 40 },
          })
        );
      }
    }
  }

  if ((profile.projects || []).length) {
    children.push(sectionHeading('Key Projects'));
    for (const proj of profile.projects) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: proj.techStack?.length
                ? `${proj.name} (${proj.techStack.join(', ')})`
                : proj.name || 'Project',
              bold: true,
            }),
          ],
          spacing: { before: 100, after: 40 },
        })
      );
      for (const bullet of proj.bullets || []) {
        children.push(new Paragraph({ text: bullet, bullet: { level: 0 }, spacing: { after: 40 } }));
      }
    }
  }

  if ((profile.education || []).length) {
    children.push(sectionHeading('Education'));
    for (const edu of profile.education) {
      const line = [edu.degree, edu.institution, edu.year, edu.score].filter(Boolean).join(' — ');
      children.push(new Paragraph({ text: line, spacing: { after: 40 } }));
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBuffer(doc);
}
