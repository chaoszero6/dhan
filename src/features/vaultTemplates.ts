export interface VaultTemplate {
  key: string;
  label: string;
  icon: string;
  fields: { key: string; label: string; secret?: boolean; placeholder?: string }[];
  hasExpiry?: boolean;
}

export const VAULT_TEMPLATES: VaultTemplate[] = [
  { key: 'aadhaar', label: 'Aadhaar', icon: '🪪', fields: [{ key: 'number', label: 'Aadhaar number', secret: true, placeholder: '1234 5678 9012' }, { key: 'name', label: 'Name as on card' }, { key: 'vid', label: 'Virtual ID (optional)', secret: true }] },
  { key: 'pan', label: 'PAN', icon: '💳', fields: [{ key: 'number', label: 'PAN', secret: true, placeholder: 'ABCDE1234F' }, { key: 'name', label: 'Name' }, { key: 'dob', label: 'Date of birth' }] },
  { key: 'passport', label: 'Passport', icon: '🛂', hasExpiry: true, fields: [{ key: 'number', label: 'Passport number', secret: true }, { key: 'issued', label: 'Place of issue' }] },
  { key: 'dl', label: 'Driving licence', icon: '🚘', hasExpiry: true, fields: [{ key: 'number', label: 'DL number', secret: true }, { key: 'class', label: 'Vehicle classes' }] },
  { key: 'voter', label: 'Voter ID', icon: '🗳️', fields: [{ key: 'number', label: 'EPIC number', secret: true }] },
  { key: 'bank', label: 'Bank account', icon: '🏦', fields: [{ key: 'bank', label: 'Bank' }, { key: 'account', label: 'Account number', secret: true }, { key: 'ifsc', label: 'IFSC' }, { key: 'nominee', label: 'Nominee' }] },
  { key: 'policy', label: 'Insurance policy', icon: '🛡️', hasExpiry: true, fields: [{ key: 'insurer', label: 'Insurer' }, { key: 'number', label: 'Policy number', secret: true }, { key: 'nominee', label: 'Nominee' }, { key: 'agent', label: 'Agent / helpline' }] },
  { key: 'demat', label: 'Demat / MF folio', icon: '📈', fields: [{ key: 'broker', label: 'Broker / AMC' }, { key: 'id', label: 'Client ID / Folio', secret: true }, { key: 'nominee', label: 'Nominee' }] },
  { key: 'property', label: 'Property papers', icon: '🏠', fields: [{ key: 'address', label: 'Property address' }, { key: 'reg', label: 'Registration / survey no.', secret: true }, { key: 'location', label: 'Where originals are kept' }] },
  { key: 'rc', label: 'Vehicle RC', icon: '🚗', hasExpiry: true, fields: [{ key: 'reg', label: 'Registration number' }, { key: 'chassis', label: 'Chassis number', secret: true }] },
  { key: 'will', label: 'Will & nominations', icon: '📜', fields: [{ key: 'location', label: 'Where the will is kept' }, { key: 'executor', label: 'Executor' }, { key: 'lawyer', label: 'Lawyer contact' }] },
  { key: 'other', label: 'Other document', icon: '📁', hasExpiry: true, fields: [{ key: 'number', label: 'Number / ID', secret: true }] },
];
