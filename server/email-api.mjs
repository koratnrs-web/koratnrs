// Email API for Postfix + Dovecot
// This module handles email sending through the local SMTP server

import nodemailer from 'nodemailer';
import { createTransport } from 'nodemailer';

/**
 * Email configuration for Postfix + Dovecot
 */
const emailConfig = {
  host: process.env.SMTP_HOST || 'localhost',
  port: parseInt(process.env.SMTP_PORT) || 25,
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || ''
  },
  tls: {
    rejectUnauthorized: false // Allow self-signed certificates
  }
};

/**
 * Create transporter for Postfix
 */
function createPostfixTransporter() {
  try {
    // For Postfix, we typically use the local sendmail command
    // or connect directly to localhost:25
    if (process.env.SMTP_USE_SENDMAIL === 'true') {
      return createTransport({
        sendmail: true,
        newline: 'unix',
        path: '/usr/sbin/sendmail'
      });
    }

    // Direct connection to Postfix
    return createTransport(emailConfig);
  } catch (error) {
    console.error('Error creating email transporter:', error);
    throw new Error('ไม่สามารถสร้าง email transporter ได้');
  }
}

/**
 * Send email through Postfix
 */
async function sendEmailViaPostfix(emailData) {
  const transporter = createPostfixTransporter();
  
  try {
    const mailOptions = {
      from: process.env.SMTP_FROM || 'noreply@localhost',
      to: emailData.to,
      cc: emailData.cc && emailData.cc.length > 0 ? emailData.cc.join(', ') : undefined,
      subject: emailData.subject,
      html: emailData.html,
      text: emailData.text
    };

    console.log('Sending email via Postfix:', {
      to: mailOptions.to,
      cc: mailOptions.cc,
      subject: mailOptions.subject
    });

    const result = await transporter.sendMail(mailOptions);
    
    console.log('Email sent successfully via Postfix:', result.messageId);
    
    return {
      success: true,
      messageId: result.messageId,
      message: 'อีเมลถูกส่งเรียบร้อยแล้ว'
    };

  } catch (error) {
    console.error('Error sending email via Postfix:', error);
    
    // Handle specific Postfix errors
    if (error.code === 'ECONNREFUSED') {
      throw new Error('ไม่สามารถเชื่อมต่อกับ Postfix server ได้ กรุณาตรวจสอบการตั้งค่า SMTP');
    } else if (error.code === 'EAUTH') {
      throw new Error('การยืนยันตัวตนกับ Postfix server ล้มเหลว กรุณาตรวจสอบ username และ password');
    } else if (error.code === 'ETIMEDOUT') {
      throw new Error('การเชื่อมต่อกับ Postfix server หมดเวลา กรุณาตรวจสอบการตั้งค่าเครือข่าย');
    }
    
    throw new Error(`เกิดข้อผิดพลาดในการส่งอีเมล: ${error.message}`);
  } finally {
    transporter.close();
  }
}

/**
 * Validate email data
 */
function validateEmailData(emailData) {
  const errors = [];

  if (!emailData.to || !emailData.to.trim()) {
    errors.push('ต้องระบุผู้รับอีเมล');
  }

  if (!emailData.subject || !emailData.subject.trim()) {
    errors.push('ต้องระบุหัวข้ออีเมล');
  }

  if (!emailData.html && !emailData.text) {
    errors.push('ต้องระบุเนื้อหาอีเมล (HTML หรือ Text)');
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (emailData.to && !emailRegex.test(emailData.to.trim())) {
    errors.push('รูปแบบอีเมลผู้รับไม่ถูกต้อง');
  }

  if (emailData.cc && Array.isArray(emailData.cc)) {
    emailData.cc.forEach((email, index) => {
      if (email && !emailRegex.test(email.trim())) {
        errors.push(`รูปแบบอีเมล CC ที่ ${index + 1} ไม่ถูกต้อง`);
      }
    });
  }

  return errors;
}

/**
 * Email API handler
 */
export async function handleEmailRequest(req, res) {
  try {
    const { to, cc, subject, html, text } = req.body;

    // Validate request data
    const validationErrors = validateEmailData({ to, cc, subject, html, text });
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'ข้อมูลไม่ถูกต้อง',
        errors: validationErrors
      });
    }

    // Send email via Postfix
    const result = await sendEmailViaPostfix({
      to: to.trim(),
      cc: cc && Array.isArray(cc) ? cc.filter(email => email && email.trim()) : [],
      subject: subject.trim(),
      html: html || '',
      text: text || ''
    });

    res.json(result);

  } catch (error) {
    console.error('Email API error:', error);
    
    res.status(500).json({
      success: false,
      message: 'เกิดข้อผิดพลาดในการส่งอีเมล',
      error: error.message
    });
  }
}

/**
 * Health check for email service
 */
export async function checkEmailServiceHealth(req, res) {
  try {
    const transporter = createPostfixTransporter();
    
    // Test connection
    await transporter.verify();
    
    res.json({
      success: true,
      message: 'Email service is healthy',
      config: {
        host: emailConfig.host,
        port: emailConfig.port,
        secure: emailConfig.secure
      }
    });
    
    transporter.close();
    
  } catch (error) {
    console.error('Email service health check failed:', error);
    
    res.status(503).json({
      success: false,
      message: 'Email service is not healthy',
      error: error.message
    });
  }
}

// Export for use in main server
export { createPostfixTransporter, sendEmailViaPostfix, validateEmailData };
