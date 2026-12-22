import { calendarDay, checklistRecordKey } from './postLaunchChecklist.js';

const LAUNCH_DAY = calendarDay('2027-01-04');
const WINDOW_DAYS = 60;
const TRIFECTA_MATERIALS = new Set([
  'Anito-cel IVA (digital only)',
  'Anito-cel Leave Behind (digital)',
  'Anito-cel Leave Behind (print)',
]);

const recordKey = (value) => typeof value === 'string' ? checklistRecordKey(value) : '';
const hasMmTopic = (topics) => Array.isArray(topics) && topics.some((topic) =>
  typeof topic === 'string' && topic.trim().toUpperCase() === 'MM');
const hasTrifectaMaterial = (materials) => Array.isArray(materials) && materials.some((material) =>
  typeof material === 'string' && TRIFECTA_MATERIALS.has(material.trim()));

// The caller maps verified CRM fields into this normalized contract. Nothing
// here infers CRM object names, relationship fields, or content identifiers.
// Active HCPs require an explicit false deletion flag; unknown flags do not
// qualify. The user-confirmed policy includes interactions exactly 60 days old.
// accountId on each normalized HCP row represents an ATC affiliation; it
// need not be the HCP's primary Account. This test reference is separate
// from the CRM batch job and the production stored-Account KPI reader.
export const calculatePostLaunchKpis = ({
  accountId, hcps, interactions, now = new Date(), includeDay60 = true,
} = {}) => {
  const accountKey = recordKey(accountId);
  if (!accountKey) throw new TypeError('A selected Account identifier is required.');
  if (!Array.isArray(hcps) || !Array.isArray(interactions)) {
    throw new TypeError('Normalized HCP and interaction arrays are required.');
  }
  if (typeof includeDay60 !== 'boolean') {
    throw new TypeError('includeDay60 must be a boolean.');
  }
  const today = calendarDay(now);
  if (today === null) throw new TypeError('A valid current calendar date is required.');

  const eligible = new Set();
  for (const hcp of hcps) {
    if (!hcp || recordKey(hcp.accountId) !== accountKey
      || hcp.isMmTarget !== true || hcp.isCarTTreater !== true || hcp.isDeleted !== false) continue;
    const hcpKey = recordKey(hcp.hcpId);
    if (!hcpKey) throw new TypeError('An eligible HCP has no valid identifier.');
    eligible.add(hcpKey);
  }

  const reached = new Set();
  const trifectaReached = new Set();
  for (const interaction of interactions) {
    if (!interaction || recordKey(interaction.accountId) !== accountKey) continue;
    const hcpKey = recordKey(interaction.hcpId);
    if (!eligible.has(hcpKey)) continue;
    const day = calendarDay(interaction.date);
    if (day === null) throw new TypeError('An eligible HCP interaction has an invalid calendar date.');
    const age = today - day;
    if (day < LAUNCH_DAY || age < 0 || (includeDay60 ? age > WINDOW_DAYS : age >= WINDOW_DAYS)) continue;
    if (interaction.isCommercial !== true || interaction.isSubmitted !== true) continue;

    if (hasMmTopic(interaction.discussionTopics)) reached.add(hcpKey);
    if (interaction.hasTrifectaKeyMessage === true || interaction.mmIvaSummaryAccessed === true
      || hasTrifectaMaterial(interaction.productToolsUsed)) trifectaReached.add(hcpKey);
  }

  const total = eligible.size;
  return {
    reach: { reached: reached.size, total, status: 'ready' },
    trifecta: { reached: trifectaReached.size, total, status: 'ready' },
  };
};

const asCount = (value) => {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return 0n;
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  }
  if (typeof value === 'string' && /^\d{1,18}$/.test(value.trim())) return BigInt(value.trim());
  return null;
};

export const formatPostLaunchKpi = (metric) => {
  if (metric?.status !== 'ready') return null;
  const reached = asCount(metric.reached);
  const total = asCount(metric.total);
  if (reached === null || total === null) return null;
  // Display CRM-owned counts as supplied, including when a blank total
  // becomes zero. The page does not recalculate or repair batch results.
  const counts = `${reached} / ${total}`;
  if (total === 0n) return { counts, percentage: null };
  // Calculate tenths of a percentage point without losing any of the 18
  // stored digits. Integer rounding is stable at halfway boundaries.
  const tenths = (reached * 1000n + total / 2n) / total;
  const fraction = tenths % 10n;
  const percentage = `${tenths / 10n}${fraction ? `.${fraction}` : ''}%`;
  return { counts, percentage };
};

export const buildStoredPostLaunchKpi = (numerator, denominator) => {
  const metric = {
    reached: numerator?.value ?? null,
    total: denominator?.value ?? null,
    status: 'unavailable',
  };
  if (numerator?.status !== 'ready' || denominator?.status !== 'ready') return metric;
  // A blank field is a valid zero. A failed or inaccessible field remains
  // unavailable, so field permissions/errors cannot masquerade as zero.
  metric.reached = metric.reached === null ? 0 : metric.reached;
  metric.total = metric.total === null ? 0 : metric.total;
  metric.status = 'ready';
  if (!formatPostLaunchKpi(metric)) metric.status = 'unavailable';
  return metric;
};

export const canViewCommercialPostLaunchKpis = (profileName) => {
  if (typeof profileName !== 'string') return false;
  const profile = profileName.trim().toLowerCase().replace(/[_\u2013\u2014-]+/g, ' ').replace(/\s+/g, ' ');
  if (!profile || /^unknown(?: profile)?$/.test(profile)
    || /medical|\bmsl\b|science|scientific|scientist|\bheor\b/.test(profile)) return false;
  // CRM controls access to the page and its Account fields. A resolved
  // non-Medical profile should not need a second, hardcoded name allowlist.
  return true;
};
