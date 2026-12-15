export type LabLanguageCode =
  | 'en'
  | 'hi'
  | 'gu'
  | 'mr'
  | 'ta'
  | 'te'
  | 'bn'
  | 'es'
  | 'fr'
  | 'de'
  | 'ar';

export interface LabLanguageOption {
  code: LabLanguageCode;
  name: string;
  nativeName: string;
  rtl?: boolean;
}

export const LAB_LANGUAGES: LabLanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true }
];

export interface LocalizedReportLabels {
  reportTitle: string;
  aim: string;
  theory: string;
  procedure: string;
  outputs: string;
  observations: string;
  result: string;
  viva: string;
  domain: string;
  language: string;
}

export const REPORT_LABELS_BY_LANG: Record<LabLanguageCode, LocalizedReportLabels> = {
  en: {
    reportTitle: 'Experiment Laboratory Report',
    aim: 'Aim',
    theory: 'Theory',
    procedure: 'Step-by-Step Procedure',
    outputs: 'Simulated Outputs',
    observations: 'Observation Table',
    result: 'Result & Conclusion',
    viva: 'Viva & Practice Questions',
    domain: 'Domain',
    language: 'Language'
  },
  hi: {
    reportTitle: 'प्रयोगशाला प्रयोग रिपोर्ट',
    aim: 'उद्देश्य (Aim)',
    theory: 'सिद्धांत (Theory)',
    procedure: 'चरणबद्ध विधि (Procedure)',
    outputs: 'सिम्युलेटेड परिणाम (Outputs)',
    observations: 'प्रेक्षण तालिका (Observations)',
    result: 'निष्कर्ष (Result)',
    viva: 'मौखिक प्रश्न (Viva Questions)',
    domain: 'विषय',
    language: 'भाषा'
  },
  gu: {
    reportTitle: 'પ્રયોગશાળા પ્રયોગ અહેવાલ',
    aim: 'હેતુ (Aim)',
    theory: 'સિદ્ધાંત (Theory)',
    procedure: 'પદ્ધતિ (Procedure)',
    outputs: 'સિમ્યુલેટેડ પરિણામો',
    observations: 'અવલોકન કોષ્ટક',
    result: 'પરિણામ અને નિષ્કર્ષ',
    viva: 'વાઇવા પ્રશ્નો',
    domain: 'વિષય',
    language: 'ભાષા'
  },
  mr: {
    reportTitle: 'प्रयोगशाळा प्रयोग अहवाल',
    aim: 'उद्देश (Aim)',
    theory: 'सिद्धांत (Theory)',
    procedure: 'कृती (Procedure)',
    outputs: 'सिम्युलेटेड आउटपुट',
    observations: 'निरीक्षण तक्ता',
    result: 'निष्कर्ष (Result)',
    viva: 'तोंडी प्रश्न (Viva)',
    domain: 'विषय',
    language: 'भाषा'
  },
  ta: {
    reportTitle: 'ஆய்வக சோதனை அறிக்கை',
    aim: 'நோக்கம் (Aim)',
    theory: 'கோட்பாடு (Theory)',
    procedure: 'செய்முறை (Procedure)',
    outputs: 'கணக்கீட்டு வெளியீடுகள்',
    observations: 'அவதானிப்பு அட்டவணை',
    result: 'முடிவு (Result)',
    viva: 'வாய்மொழி வினாக்கள்',
    domain: 'துறை',
    language: 'மொழி'
  },
  te: {
    reportTitle: 'ప్రయోగశాల ప్రయోగ నివేదిక',
    aim: 'లక్ష్యం (Aim)',
    theory: 'సిద్ధాంతం (Theory)',
    procedure: 'విధానం (Procedure)',
    outputs: 'అనుకరణ ఫలితాలు',
    observations: 'పరిశీలన పట్టిక',
    result: 'ఫలితం (Result)',
    viva: 'వైవా ప్రశ్నలు',
    domain: 'విభాగం',
    language: 'భాష'
  },
  bn: {
    reportTitle: 'পরীক্ষাগার প্রতিবেদন',
    aim: 'উদ্দেশ্য (Aim)',
    theory: 'তত্ত্ব (Theory)',
    procedure: 'কার্যপ্রণালী (Procedure)',
    outputs: 'সিমুলেটেড ফলাফল',
    observations: 'পর্যবেক্ষণ সারণী',
    result: 'ফলাফল ও উপসংহার',
    viva: 'ভাইভা প্রশ্ন',
    domain: 'বিষয়',
    language: 'ভাষা'
  },
  es: {
    reportTitle: 'Informe de Laboratorio de Experimentos',
    aim: 'Objetivo',
    theory: 'Teoría',
    procedure: 'Procedimiento Paso a Paso',
    outputs: 'Resultados Simulados',
    observations: 'Tabla de Observaciones',
    result: 'Resultado y Conclusión',
    viva: 'Preguntas de Evaluación',
    domain: 'Área',
    language: 'Idioma'
  },
  fr: {
    reportTitle: "Rapport d'Expérience de Laboratoire",
    aim: 'Objectif',
    theory: 'Théorie',
    procedure: 'Procédure Étape par Étape',
    outputs: 'Résultats Simulés',
    observations: "Tableau d'Observations",
    result: 'Résultat et Conclusion',
    viva: 'Questions Orales',
    domain: 'Domaine',
    language: 'Langue'
  },
  de: {
    reportTitle: 'Experiment-Laborbericht',
    aim: 'Ziel',
    theory: 'Theorie',
    procedure: 'Schritt-für-Schritt-Anleitung',
    outputs: 'Simulierte Ergebnisse',
    observations: 'Beobachtungstabelle',
    result: 'Ergebnis & Fazit',
    viva: 'Prüfungsfragen',
    domain: 'Fachgebiet',
    language: 'Sprache'
  },
  ar: {
    reportTitle: 'تقرير تجربة المختبر',
    aim: 'الهدف',
    theory: 'النظرية',
    procedure: 'خطوات التجربة',
    outputs: 'النتائج المحاكاة',
    observations: 'جدول الملاحظات',
    result: 'النتيجة والاستنتاج',
    viva: 'أسئلة المراجعة',
    domain: 'المجال',
    language: 'اللغة'
  }
};

export function getLanguageOption(code?: string): LabLanguageOption {
  return LAB_LANGUAGES.find(l => l.code === code) || LAB_LANGUAGES[0];
}
