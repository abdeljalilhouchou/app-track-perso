export const toastFr = {
  close: "Fermer le message",
  now: "maint.",
  undo: "Annuler",
  failed: "Action impossible",
  unexpected: "Une erreur inattendue est survenue. Réessaie.",
  habit: {
    done: "Validée",
    firstDay: "Validée · premier jour de la série",
    days: "Validée · {count} jours de suite",
    weeks: "Validée · {count} semaines de suite",
    undone: "Plus validée aujourd’hui",
    allDone: "Journée complète",
    allDoneDetail: "{count} habitudes sur {count} validées",
  },
  water: "{current} L sur {goal} L",
  waterGoal: "Objectif de {goal} L atteint",
  theme: { title: "Apparence", light: "Clair", dark: "Sombre", system: "Automatique, comme ton appareil" },
};

export const toastEn: typeof toastFr = {
  close: "Close the message",
  now: "now",
  undo: "Undo",
  failed: "That didn’t work",
  unexpected: "Something unexpected happened. Try again.",
  habit: {
    done: "Done",
    firstDay: "Done · first day of the streak",
    days: "Done · {count} days in a row",
    weeks: "Done · {count} weeks in a row",
    undone: "No longer done today",
    allDone: "Day complete",
    allDoneDetail: "{count} of {count} habits done",
  },
  water: "{current} L of {goal} L",
  waterGoal: "{goal} L goal reached",
  theme: { title: "Appearance", light: "Light", dark: "Dark", system: "Automatic, like your device" },
};

export const toastAr: typeof toastFr = {
  close: "إغلاق الرسالة",
  now: "الآن",
  undo: "تراجع",
  failed: "تعذّر تنفيذ الإجراء",
  unexpected: "حدث خطأ غير متوقع. حاول مرة أخرى.",
  habit: {
    done: "تم الإنجاز",
    firstDay: "تم الإنجاز · أول يوم في السلسلة",
    days: "تم الإنجاز · سلسلة {count} ي",
    weeks: "تم الإنجاز · سلسلة {count} أسبوع",
    undone: "لم تعد منجزة اليوم",
    allDone: "يوم مكتمل",
    allDoneDetail: "العادات المنجزة: {count} من {count}",
  },
  water: "{current} ل من {goal} ل",
  waterGoal: "بلغت هدف {goal} ل",
  theme: { title: "المظهر", light: "فاتح", dark: "داكن", system: "تلقائي، مثل جهازك" },
};
