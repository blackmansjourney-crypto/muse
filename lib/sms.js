// Text alerts through Twilio. Does nothing until the three Twilio values are set,
// so the app runs the same with or without it.
export const smsOn = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID));

export async function sendSms(to, text) {
  if (!smsOn() || !to) return false;
  const form = new URLSearchParams({ To: to, Body: String(text).slice(0, 300) + ' Reply STOP to opt out.' });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) form.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  else form.set('From', process.env.TWILIO_FROM);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        authorization: 'Basic ' + Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64'),
      },
      body: form.toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
