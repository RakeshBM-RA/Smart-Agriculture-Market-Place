export interface IndianBankEntry {
  name: string;
  code: string;
  ifscPrefix: string;
}

export const INDIAN_BANKS: IndianBankEntry[] = [
  { name: 'State Bank of India', code: 'SBI', ifscPrefix: 'SBIN' },
  { name: 'Canara Bank', code: 'CNRB', ifscPrefix: 'CNRB' },
  { name: 'Karnataka Bank', code: 'KARB', ifscPrefix: 'KARB' },
  { name: 'HDFC Bank', code: 'HDFC', ifscPrefix: 'HDFC' },
  { name: 'ICICI Bank', code: 'ICIC', ifscPrefix: 'ICIC' },
  { name: 'Axis Bank', code: 'UTIB', ifscPrefix: 'UTIB' },
  { name: 'Bank of Baroda', code: 'BARB', ifscPrefix: 'BARB' },
  { name: 'Punjab National Bank', code: 'PUNB', ifscPrefix: 'PUNB' },
  { name: 'Union Bank of India', code: 'UBIN', ifscPrefix: 'UBIN' },
  { name: 'Indian Bank', code: 'IDIB', ifscPrefix: 'IDIB' },
  { name: 'Kotak Mahindra Bank', code: 'KKBK', ifscPrefix: 'KKBK' },
  { name: 'Federal Bank', code: 'FDRL', ifscPrefix: 'FDRL' },
  { name: 'IndusInd Bank', code: 'INDB', ifscPrefix: 'INDB' },
  { name: 'IDFC First Bank', code: 'IDFB', ifscPrefix: 'IDFB' },
  { name: 'Yes Bank', code: 'YESB', ifscPrefix: 'YESB' },
  { name: 'Bank of India', code: 'BKID', ifscPrefix: 'BKID' },
  { name: 'Central Bank of India', code: 'CBIN', ifscPrefix: 'CBIN' },
  { name: 'South Indian Bank', code: 'SIBL', ifscPrefix: 'SIBL' },
  { name: 'Karur Vysya Bank', code: 'KVBL', ifscPrefix: 'KVBL' },
  { name: 'Karnataka Gramin Bank', code: 'PKGB', ifscPrefix: 'PKGB' },
  { name: 'Karnataka Vikas Grameena Bank', code: 'KVGB', ifscPrefix: 'KVGB' },
  { name: 'Indian Overseas Bank', code: 'IOBA', ifscPrefix: 'IOBA' },
  { name: 'UCO Bank', code: 'UCBA', ifscPrefix: 'UCBA' },
  { name: 'Bank of Maharashtra', code: 'MAHB', ifscPrefix: 'MAHB' },
  { name: 'Punjab & Sind Bank', code: 'PSIB', ifscPrefix: 'PSIB' },
  { name: 'City Union Bank', code: 'CIUB', ifscPrefix: 'CIUB' },
  { name: 'Tamilnad Mercantile Bank', code: 'TMBL', ifscPrefix: 'TMBL' },
];

export function suggestIndianBanks(query: string): IndianBankEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return INDIAN_BANKS.slice(0, 10);
  return INDIAN_BANKS.filter(
    (b) =>
      b.name.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      b.ifscPrefix.toLowerCase().includes(q)
  ).slice(0, 10);
}
