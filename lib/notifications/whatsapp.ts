interface WhatsAppDigestData {
  dueCount: number;
  streak: number;
  weakPattern: string;
  topProblems: { title: string; difficulty: string }[];
}

export async function sendWhatsAppMessage(phone: string, apiKey: string, message: string): Promise<boolean> {
  const url =
    'https://api.callmebot.com/whatsapp.php?phone=' +
    encodeURIComponent(phone) +
    '&text=' +
    encodeURIComponent(message) +
    '&apikey=' +
    encodeURIComponent(apiKey);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.error('Failed to send WhatsApp message');
      return false;
    }
    const text = await response.text();
    if (text.includes('Error') || text.includes('Message not sent')) {
      console.error('Callmebot error:', text);
      return false;
    }
    return true;
  } catch (error) {
    console.error('WhatsApp send error:', error);
    return false;
  }
}

export function buildWhatsAppDigestMessage(data: WhatsAppDigestData): string {
  const lines = data.topProblems.map((problem, index) => {
    return index + 1 + '. ' + problem.title + ' (' + problem.difficulty + ')';
  });
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://leetlog.vercel.app';
  return [
    'LeetLog Weekly Digest',
    '',
    'Due this week: ' + data.dueCount,
    'Streak: ' + data.streak + ' days',
    'Weakest Pattern: ' + data.weakPattern,
    '',
    'Top problems to review:',
    ...lines,
    '',
    'Open LeetLog: ' + appUrl,
  ].join('\n');
}
