import sgMail from '@sendgrid/mail';

export interface EmailOptions {
  email: string;
  subject: string;
  message: string;
  html?: string;
}

const sendEmail = async (options: EmailOptions): Promise<void> => {
  const apiKey = process.env.SENDGRID_API_KEY || process.env.sendgrid_api_key;
  if (!apiKey) {
    console.warn('⚠️ SendGrid API key missing in .env. Falling back to console log.');
    console.log(`[Would Send Email to] ${options.email}`);
    console.log(`[Subject] ${options.subject}`);
    console.log(`[Message] ${options.message}`);
    return;
  }

  sgMail.setApiKey(apiKey);

  const msg = {
    to: options.email,
    from: process.env.FROM_EMAIL || 'noreply@taskflow.com',
    subject: options.subject,
    text: options.message,
    ...(options.html ? { html: options.html } : {}),
  };

  try {
    await sgMail.send(msg);
    console.log('Email sent successfully to:', options.email);
  } catch (error: unknown) {
    console.error('SendGrid Error:', error);
    throw error;
  }
};

export default sendEmail;
