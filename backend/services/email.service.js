const nodemailer = require('nodemailer');
const pool = require('../config/db');

const transporter = nodemailer.createTransport({
  host: process.env.MAIL_HOST || 'sandbox.smtp.mailtrap.io',
  port: parseInt(process.env.MAIL_PORT || '2525'),
  auth: {
    user: process.env.MAIL_USER || '',
    pass: process.env.MAIL_PASS || ''
  }
});

async function sendEmail({ to, toName, subject, html }) {
  if (!process.env.MAIL_USER) {
    console.warn('[email] MAIL_USER 未設定，略過寄信');
    return null;
  }
  const info = await transporter.sendMail({
    from: `"Paw-fect 寵物空間" <${process.env.MAIL_FROM || 'noreply@pawfect.com'}>`,
    to: `"${toName}" <${to}>`,
    subject,
    html
  });
  return info;
}

async function logEmail({ toEmail, toName, subject, body, type, reservationId = null, petId = null }) {
  try {
    await pool.query(
      'INSERT INTO email_logs (toEmail, toName, subject, body, type, reservationId, petId) VALUES (?,?,?,?,?,?,?)',
      [toEmail, toName, subject, body, type, reservationId, petId]
    );
  } catch (err) {
    console.error('[logEmail]', err);
  }
}

function buildServiceCompleteHtml({ ownerName, petNames, reservationId, reservationType }) {
  const typeText = reservationType === 'grooming' ? '美容' : '住宿照護';
  return `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:30px;background:#faf1ea;border-radius:12px;">
  <div style="background:#9d6d45;color:white;padding:20px 30px;border-radius:8px 8px 0 0;text-align:center;">
    <h1 style="margin:0;font-size:22px;">🐾 Paw-fect 寵物空間</h1>
    <p style="margin:8px 0 0;font-size:14px;opacity:0.9;">寵物服務完成通知</p>
  </div>
  <div style="background:white;padding:30px;border-radius:0 0 8px 8px;">
    <p style="font-size:16px;color:#333;">您好，<strong>${ownerName}</strong> 飼主</p>
    <p style="color:#555;line-height:1.8;">
      感謝您選擇 <strong>Paw-fect 寵物空間</strong> 為您的愛寵提供${typeText}服務。<br>
      我們很高興通知您，您的愛寵的服務已順利完成！
    </p>
    <div style="background:#f5ede6;border-radius:8px;padding:16px 20px;margin:20px 0;">
      <p style="margin:0 0 8px;color:#9d6d45;font-weight:bold;">服務資訊</p>
      <p style="margin:4px 0;color:#555;">📋 服務單號：<strong>#${reservationId}</strong></p>
      <p style="margin:4px 0;color:#555;">🐾 服務寵物：<strong>${petNames}</strong></p>
      <p style="margin:4px 0;color:#555;">✅ 服務類型：<strong>${typeText}</strong></p>
    </div>
    <p style="color:#555;line-height:1.8;">
      再麻煩您於今日盡快蒞臨本店帶走您的毛孩，若超過約定取回時間，將依規定 <strong>加收額外費用</strong>，敬請見諒。
    </p>
    <p style="color:#555;line-height:1.8;">
      如有任何疑問，歡迎致電本店或親臨門市洽詢，我們竭誠為您服務。
    </p>
    <p style="color:#555;line-height:1.8;">期待下次再與您的愛寵相見！🐶🐱</p>
    <hr style="border:none;border-top:1px solid #e8d8c8;margin:20px 0;">
    <p style="font-size:12px;color:#aaa;text-align:center;">
      此為系統自動發送郵件，請勿直接回覆。<br>Paw-fect 寵物空間
    </p>
  </div>
</div>`;
}

function buildIncidentHtml({ ownerName, petName, incidentTime, description, location, handling, handlerName }) {
  return `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:30px;background:#faf1ea;border-radius:12px;">
  <div style="background:#c0392b;color:white;padding:20px 30px;border-radius:8px 8px 0 0;text-align:center;">
    <h1 style="margin:0;font-size:22px;">⚠️ Paw-fect 寵物空間</h1>
    <p style="margin:8px 0 0;font-size:14px;opacity:0.9;">寵物異常狀況通知</p>
  </div>
  <div style="background:white;padding:30px;border-radius:0 0 8px 8px;">
    <p style="font-size:16px;color:#333;">您好，<strong>${ownerName}</strong> 飼主</p>
    <p style="color:#555;line-height:1.8;">
      我們必須通知您，您的愛寵 <strong>${petName}</strong> 在本店服務期間發生了一項異常狀況，以下為詳細資訊：
    </p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr style="background:#fff0f0;">
        <td style="padding:10px 14px;font-weight:bold;color:#c0392b;width:120px;border:1px solid #f5c6cb;">寵物名稱</td>
        <td style="padding:10px 14px;color:#333;border:1px solid #f5c6cb;">${petName}</td>
      </tr>
      <tr>
        <td style="padding:10px 14px;font-weight:bold;color:#c0392b;border:1px solid #f5c6cb;">發生時間</td>
        <td style="padding:10px 14px;color:#333;border:1px solid #f5c6cb;">${incidentTime}</td>
      </tr>
      <tr style="background:#fff0f0;">
        <td style="padding:10px 14px;font-weight:bold;color:#c0392b;border:1px solid #f5c6cb;">發生位置</td>
        <td style="padding:10px 14px;color:#333;border:1px solid #f5c6cb;">${location}</td>
      </tr>
      <tr>
        <td style="padding:10px 14px;font-weight:bold;color:#c0392b;border:1px solid #f5c6cb;">事件描述</td>
        <td style="padding:10px 14px;color:#333;border:1px solid #f5c6cb;">${description}</td>
      </tr>
      <tr style="background:#fff0f0;">
        <td style="padding:10px 14px;font-weight:bold;color:#c0392b;border:1px solid #f5c6cb;">處理方式</td>
        <td style="padding:10px 14px;color:#333;border:1px solid #f5c6cb;">${handling}</td>
      </tr>
      <tr>
        <td style="padding:10px 14px;font-weight:bold;color:#c0392b;border:1px solid #f5c6cb;">處理人員</td>
        <td style="padding:10px 14px;color:#333;border:1px solid #f5c6cb;">${handlerName}</td>
      </tr>
    </table>
    <div style="background:#fff0f0;border:1px solid #f5c6cb;border-radius:6px;padding:14px 18px;margin:16px 0;">
      <p style="margin:0;color:#c0392b;font-weight:bold;">⚠️ 建議您盡快與本店聯繫，進一步了解您愛寵的最新狀況。</p>
    </div>
    <hr style="border:none;border-top:1px solid #e8d8c8;margin:20px 0;">
    <p style="font-size:12px;color:#aaa;text-align:center;">
      此為系統自動發送郵件，請勿直接回覆。<br>Paw-fect 寵物空間
    </p>
  </div>
</div>`;
}

module.exports = { sendEmail, logEmail, buildServiceCompleteHtml, buildIncidentHtml };
