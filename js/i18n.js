/* Translations for نوباتي / MyShifts */
const I18N = {
  ar: {
    appName: 'نوباتي',
    today: 'النهاردة',
    prevMonth: 'الشهر اللي فات',
    nextMonth: 'الشهر الجاي',
    paintMode: 'وضع الرسم',
    paintHint: 'اختار نوع وبعدين دوس على الأيام',
    eraser: 'مسح',
    settings: 'الإعدادات',
    back: 'رجوع',
    language: 'اللغة',
    langAuto: 'زي لغة الموبايل',
    theme: 'المظهر',
    themeAuto: 'زي الموبايل',
    themeLight: 'فاتح',
    themeDark: 'داكن',
    weekStart: 'أول يوم في الأسبوع',
    shiftTypes: 'أنواع الشيفتات',
    addType: '+ إضافة نوع',
    edit: 'تعديل',
    editType: 'تعديل النوع',
    newType: 'نوع جديد',
    typeName: 'الاسم',
    noHours: 'من غير ساعات (زي الإجازة)',
    start: 'من',
    end: 'لـ',
    color: 'اللون',
    hoursLabel: (h) => `${fmtNum(h)} ساعة`,
    overnight: 'بيعدّي لليوم اللي بعده',
    cancel: 'إلغاء',
    save: 'حفظ',
    confirm: 'تأكيد',
    delete: 'مسح',
    backup: 'نسخة احتياطية',
    backupHint: 'بياناتك محفوظة على الموبايل ده بس. صدّر ملف واحتفظ بيه عشان لو غيّرت الموبايل أو مسحت التطبيق.',
    export: 'تصدير ملف',
    import: 'استيراد ملف',
    importConfirm: 'الاستيراد هيستبدل كل بياناتك الحالية. تكمل؟',
    importDone: 'تم الاستيراد',
    importFail: 'الملف ده مش نسخة احتياطية صالحة',
    exportDone: 'تم تصدير الملف',
    shifts: 'الشيفتات',
    officialHoliday: 'إجازة رسمية',
    holidayNamePh: 'اسم الإجازة (اختياري)',
    note: 'ملاحظة',
    notePh: 'مثلاً: بدّلت مع زميل',
    clearDay: 'مسح اليوم',
    done: 'تم',
    deleteTypeConfirm: (name, n) => n > 0
      ? `النوع "${name}" مستخدم في ${fmtNum(n)} يوم، وهيتمسح منهم. تكمل؟`
      : `تمسح النوع "${name}"؟`,
    statsTitle: 'إحصائيات الشهر',
    totalHours: 'ساعات الشغل',
    shiftCount: 'عدد الشيفتات',
    holidayShifts: 'شيفتات في إجازات رسمية',
    holidayHours: 'ساعات في إجازات رسمية',
    noShifts: 'مفيش شيفتات في الشهر ده. دوس على أي يوم عشان تضيف شيفت.',
    defaultTypes: { morning: 'صبح', fullday: 'صبح/ضهر', night: 'مسائي', leave: 'إجازة' },
    months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    days: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    daysShort: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  },
  en: {
    appName: 'MyShifts',
    today: 'Today',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    paintMode: 'Paint mode',
    paintHint: 'Pick a type, then tap days',
    eraser: 'Erase',
    settings: 'Settings',
    back: 'Back',
    language: 'Language',
    langAuto: 'Phone language',
    theme: 'Appearance',
    themeAuto: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    weekStart: 'First day of week',
    shiftTypes: 'Shift types',
    addType: '+ Add type',
    edit: 'Edit',
    editType: 'Edit type',
    newType: 'New type',
    typeName: 'Name',
    noHours: 'No hours (like leave)',
    start: 'From',
    end: 'To',
    color: 'Color',
    hoursLabel: (h) => `${fmtNum(h)} h`,
    overnight: 'ends the next day',
    cancel: 'Cancel',
    save: 'Save',
    confirm: 'Confirm',
    delete: 'Delete',
    backup: 'Backup',
    backupHint: 'Your data is stored on this phone only. Export a file and keep it in case you change phones or remove the app.',
    export: 'Export file',
    import: 'Import file',
    importConfirm: 'Importing replaces all your current data. Continue?',
    importDone: 'Import complete',
    importFail: 'This file is not a valid backup',
    exportDone: 'File exported',
    shifts: 'Shifts',
    officialHoliday: 'Public holiday',
    holidayNamePh: 'Holiday name (optional)',
    note: 'Note',
    notePh: 'e.g. swapped with a colleague',
    clearDay: 'Clear day',
    done: 'Done',
    deleteTypeConfirm: (name, n) => n > 0
      ? `"${name}" is used on ${n} day(s) and will be removed from them. Continue?`
      : `Delete "${name}"?`,
    statsTitle: 'This month',
    totalHours: 'Work hours',
    shiftCount: 'Shifts',
    holidayShifts: 'Shifts on public holidays',
    holidayHours: 'Hours on public holidays',
    noShifts: 'No shifts this month. Tap any day to add one.',
    defaultTypes: { morning: 'Morning', fullday: 'Morning/Afternoon', night: 'Night', leave: 'Leave' },
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    daysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
};

let LANG = 'ar';

function fmtNum(n) {
  const rounded = Math.round(n * 100) / 100;
  return String(rounded);
}

function t(key, ...args) {
  const v = (I18N[LANG] && I18N[LANG][key]) ?? I18N.en[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}

function resolveLang(setting) {
  if (setting === 'ar' || setting === 'en') return setting;
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  for (const l of langs) {
    const code = String(l).toLowerCase().slice(0, 2);
    if (code === 'ar' || code === 'en') return code;
  }
  return 'en';
}
