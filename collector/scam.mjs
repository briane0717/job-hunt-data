// Scam and junk listings, decided from 114,000 real postings with full text (probe step 16, Dec 16 2026)
// and the warning signs the FTC lists for job scams. Each rule had to leave every real job in that
// sample alone, so the words that real postings use too ("wire transfers", "gift cards", "WhatsApp",
// "commission", "unlimited earning potential", "background check fee") are only counted in the
// sentences that ask the job seeker to pay, cash a check, or move to a chat app.
// The same rules are in the app (src/lib/scam-check.ts in Job_Hunt); keep the two in step.

/** A sentence that warns about scams or says the employer pays is not a scam ask. */
const SAFE =
  /\b(never|not|no (up-?front )?(fees?|cost|charge|payment|money)|don['’]?t|won['’]?t|doesn['’]?t|isn['’]?t|without|fraud\w*|scam\w*|suspicious|beware|phishing|impersonat\w*|legitimate|free of charge|at no (cost|charge)|cover(s|ed|ing)?|we('ll| will)? pay|company[- ]paid|paid by|paid training)\b/i;

/** Fees for getting the job itself (not bag fees, license fees or fees the job collects from customers). */
const JOB_FEE = String.raw`(enrollment|enrolment|registration|starter kit|activation|onboarding|application|processing|placement|training|admission) fees?`;
const ASKS = [
  // Paying to get or keep the job: fees, starter kits, training, software.
  new RegExp(String.raw`\b(you|candidates?|applicants?|trainees?|new hires?)\b.{0,50}\b(must|will need to|are required to|need to|have to|will be (required|asked) to)\b.{0,30}\b(pay|purchase|buy)\b.{0,50}\b(${JOB_FEE}|starter kits?|training (program|course|package|materials)s?|software|membership)\b`, 'i'),
  new RegExp(String.raw`\b(you|candidates?|applicants?|trainees?|new hires?)\s+(will|must|need to|have to|are required to)( first)?\s+pay (a|the|an|your)\b.{0,30}\b${JOB_FEE}\b`, 'i'),
  new RegExp(String.raw`^\s*pay (a|the|an)( one[- ]time| small| refundable)? ${JOB_FEE}\b`, 'i'),
  new RegExp(String.raw`\brefundable ${JOB_FEE}\b`, 'i'),
  // Fake checks: the "employer" mails a check, you deposit it and send money or buy "equipment".
  /\b(send|mail|issue|give)\b.{0,15}\byou\b.{0,25}\b(a )?(check|cheque)\b.{0,80}\b(deposit|purchase|buy|vendor|equipment|supplies|send|wire|transfer)\b/i,
  /\bdeposit (the|a|this) (check|cheque)\b.{0,80}\b(purchase|buy|send|wire|transfer|vendor)\b/i,
  /\b(purchase|buy|order)\b.{0,30}\b(equipment|supplies|software|laptop|devices?)\b.{0,30}\bfrom (our|the|an?) (approved|preferred|designated|certified) vendors?\b/i,
  // Gift cards or money transfers bought for the "employer".
  /\b(buy|purchase|send)\b.{0,25}\bgift ?cards?\b.{0,60}\b(send|share|scratch|codes?|photos?|pictures?|reimburs\w*)\b/i,
  /\b(you|your)\b.{0,80}\b(transfer|forward|send|wire|convert)\b.{0,60}\b(bitcoin|crypto\w*|western union|moneygram|zelle|cash ?app|venmo|gift ?cards?)\b/i,
  // Interviews held over chat apps instead of a call or a visit.
  /\binterviews?\b.{0,40}\b(on|via|through|over|using)\b.{0,15}\b(telegram|whatsapp|signal|wickr|kik|wechat)\b/i,
  /\b(contact|message|text|reach|add|dm)\b.{0,30}\b(us|me|the (hiring manager|recruiter|hr( team)?))\b.{0,30}\b(on|via|through|using|at)\b.{0,15}\b(telegram|whatsapp|signal|wickr|kik|wechat)\b/i,
  /\b(telegram|whatsapp|signal|wickr|kik|wechat)\b.{0,40}\b(to apply|for (an? )?interview|to (schedule|start|begin) (your|the|an) interview)\b/i,
  // Receiving and reshipping packages, or moving money through your own account.
  /\b(receive|accept)\b.{0,30}\b(packages|parcels|merchandise)\b.{0,40}\b(at|to) (your|their) (home|house|residence|address)\b.{0,60}\b(reship|re-ship|ship (them|it) (out|to)|forward|relabel)/i,
];

/** Free email services: a listing whose only contact is one, for a work-from-home job, is a common scam. */
const FREE_MAIL = /\b[a-z0-9._%+-]+@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|proton|protonmail)\.(com|me)\b/i;
const AT_HOME = /\b(remote(ly)?|work (from|at) home|from home|home[- ]based|online|virtual)\b/i;
const APPLY = /\b(send|email|e-mail|apply|resumes?|cv|contact|reach)\b/i;
/** The easy, anyone-can-do-it jobs these scams advertise. */
const EASY = /\b(data entry|typist|typing|personal assistant|virtual assistant|customer service|no experience|part[- ]time|flexible (hours|schedule)|weekly pay|earn)\b/i;
const OFFICIAL_MAIL = /\b[a-z0-9._%+-]+@(?!(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|proton|protonmail)\.)[a-z0-9-]+\.[a-z.]{2,}\b/i;

/** Placeholder listings left on a live job board ("TEST BOARD", "Do not apply"). */
const PLACEHOLDER = /^\s*(test board\b|((test( job| posting| position| role)?|do not apply|dummy (job|posting))\s*[.!]?\s*$))/i;

/** Plain text from a posting's HTML. */
export const plainText = (html) =>
  String(html || '')
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&rsquo;/g, "'");

/** True when a posting's text asks for money, a fake check, gift cards, a chat-app interview or reshipping. */
export function scamText(text, place = '') {
  const t = plainText(text);
  if (!t.trim()) return false;
  if (PLACEHOLDER.test(t)) return true;
  for (const s of t.split(/(?<=[.!?])\s+|\n+/)) {
    if (s.length > 600 || SAFE.test(s)) continue;
    if (ASKS.some((r) => r.test(s))) return true;
  }
  // A personal email as the way in, for an easy job done from home, and no company address anywhere.
  return (
    !OFFICIAL_MAIL.test(t) &&
    AT_HOME.test(`${t} ${place}`) &&
    EASY.test(t) &&
    t.split(/(?<=[.!?])\s+|\n+/).some((s) => FREE_MAIL.test(s) && APPLY.test(s))
  );
}

/** Titles that only scams and placeholders use. */
const SCAM_TITLE =
  /\b(re-?shipp(ing|er)|package forward(ing|er)|parcel forward(ing|er)|envelope stuff(ing|er)|money (transfer|mule) agent|financial courier|test job|do not apply)\b|^\s*test\s*$/i;
export const isScamTitle = (title) => SCAM_TITLE.test(String(title || ''));

/** Titles scams use to draw people in; with no description at all they aren't worth showing. */
const LURE = /\b(data entry|typist|work (from|at) home|wfh|no experience (needed|required|necessary)|online (job|work)|envelope|packag(e|ing) (handler|processor) from home)\b/i;
/** A lure title whose board, which shows full postings, shows nothing for it. */
export const emptyLure = (title, text) => LURE.test(String(title || '')) && plainText(text).trim().length < 40;

/**
 * Posters that aren't employers, decided from their listings (Dec 16 2026):
 * - jobs.lever.co/destinationknot: about 490 "remote" travel and hotel booking jobs, the same few
 *   templates in every state, "No Experience Needed", paid only by commission, pitched as "build your
 *   own business" with a host agency: a sign-up for selling travel, not a job.
 * Matched on the start of the listing's id, which names the board.
 */
const NOT_EMPLOYERS = ['lv:destinationknot:'];
export const notEmployer = (id) => NOT_EMPLOYERS.some((p) => String(id || '').startsWith(p));
