// Email through Resend. Quietly does nothing when RESEND_API_KEY is not set.
export async function sendEmail({ to, subject, heading, lines, button, url, label = 'MUSE', replyTo }) {
  if (!process.env.RESEND_API_KEY || !to) return false;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html =
    `<div style="background:#0A0A0A;padding:40px 28px;font-family:Georgia,serif;color:#F2EEE6">` +
    `<div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8A8479">${esc(label)}</div>` +
    `<div style="height:1px;width:48px;background:#C9A961;margin:22px 0"></div>` +
    `<div style="font-size:34px;line-height:1.05">${esc(heading)}</div>` +
    (lines || []).map((l) => `<p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#B5AFA4;white-space:pre-wrap">${esc(l)}</p>`).join('') +
    (url ? `<p style="margin:28px 0"><a href="${esc(url)}" style="background:#F2EEE6;color:#0A0A0A;padding:16px 26px;font-family:Arial,sans-serif;font-size:12px;letter-spacing:3px;text-transform:uppercase;text-decoration:none;font-weight:bold">${esc(button || 'Open')}</a></p>` : '') +
    `<div style="font-family:Arial,sans-serif;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#8A8479;margin-top:36px">powered by ATCH<span style="color:#C9A961">É</span></div></div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.RESEND_API_KEY },
      body: JSON.stringify({ from: process.env.RESEND_FROM || 'MUSE <studio@atcheofficial.com>', to: [to], reply_to: replyTo || process.env.REPLY_TO || 'xavier@atcheofficial.com', subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
