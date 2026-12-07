import { Resend } from 'resend';

let resendClient: Resend | null = null;

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not set. Add it to your environment before sending email.');
  }

  if (!resendClient) {
    resendClient = new Resend(apiKey);
  }

  return resendClient;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

interface DigestData {
  name: string;
  dueCount: number;
  streak: number;
  weakPattern: string;
  weakPatternRating: string;
  topProblems: { title: string; difficulty: string; pattern: string; daysOverdue: number }[];
  patternBreakdown: { name: string; count: number; rating: string }[];
}

export async function sendWeeklyDigestEmail(to: string, data: DigestData) {
  const { name, dueCount, streak, weakPattern, weakPatternRating, topProblems, patternBreakdown } = data;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://leetlog.vercel.app';

  const topProblemsHtml = topProblems
    .map(
      (p, i) =>
        '<li>' +
        (i + 1) +
        '. ' +
        escapeHtml(p.title) +
        ' (' +
        escapeHtml(p.difficulty) +
        ') - ' +
        escapeHtml(p.pattern) +
        ', due ' +
        p.daysOverdue +
        ' days ago</li>'
    )
    .join('');

  const patternBreakdownHtml = patternBreakdown
    .map(
      (p) =>
        '<li>' +
        escapeHtml(p.name) +
        ' - ' +
        p.count +
        ' problems (avg rating: ' +
        escapeHtml(p.rating) +
        '/4)</li>'
    )
    .join('');

  const html =
    '<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">' +
    '<h2>Your LeetLog Weekly Digest</h2>' +
    '<p>Hi ' + escapeHtml(name) + ',</p>' +
    '<p>Here is your weekly revision summary:</p>' +
    '<ul style="list-style: none; padding: 0;">' +
    '<li><strong>PROBLEMS DUE THIS WEEK:</strong> ' + dueCount + '</li>' +
    '<li><strong>CURRENT STREAK:</strong> ' + streak + ' days</li>' +
    '<li><strong>WEAKEST PATTERN:</strong> ' + escapeHtml(weakPattern) + ' (avg rating: ' + escapeHtml(weakPatternRating) + '/4)</li>' +
    '</ul>' +
    '<h3>TOP PROBLEMS TO FOCUS ON:</h3>' +
    '<ul>' + topProblemsHtml + '</ul>' +
    '<h3>PATTERN BREAKDOWN:</h3>' +
    '<ul>' + patternBreakdownHtml + '</ul>' +
    '<p>' +
    '<a href="' + appUrl + '/dashboard" style="display:inline-block;padding:10px 20px;background:#6366f1;color:white;text-decoration:none;border-radius:5px;">Start This Week Review</a>' +
    '</p>' +
    '<hr style="border:none;border-top:1px solid #eaeaea;margin-top:40px;" />' +
    '<p style="font-size:12px;color:#888;">LeetLog | <a href="' + appUrl + '/settings" style="color:#888;">Unsubscribe</a></p>' +
    '</div>';

  await getResendClient().emails.send({
    from: process.env.RESEND_FROM_EMAIL || 'digest@leetlog.app',
    to,
    subject: 'Your LeetLog Weekly Digest - ' + dueCount + ' problems due this week',
    html,
  });
}
