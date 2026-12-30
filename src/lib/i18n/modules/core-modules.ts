/** Profile > My modules: the modules that are on by default. */
export const coreModulesFr = {
  nutrition: { name: "Repas", desc: "Repas, calories, eau et poids." },
  humeur: { name: "Humeur", desc: "Ton humeur du jour et ce qui l’influence." },
  sommeil: { name: "Sommeil", desc: "Tes nuits, leur durée et leur qualité." },
  bilan: { name: "Bilan", desc: "Ta semaine résumée et ton objectif suivant." },
  objectifs: { name: "Objectifs", desc: "Tes grands objectifs, comme des sommets à gravir." },
  amis: { name: "Amis", desc: "Tes proches, vos progrès et vos défis. Tu choisis ce que tu montres." },
  enabled: "{name} : activé.",
  disabled: "{name} : désactivé.",
  disableConfirm: "Désactiver {name} ? Le module et ses rappels sont masqués. Tes données sont gardées : tu les retrouveras en le réactivant.",
  kept: "Désactiver un module le masque partout, avec ses rappels. Tes données sont gardées.",
  schema: "Ce réglage sera disponible après la mise à jour de la base de données.",
  order: { move: "Déplacer", done: "Terminé", hint: "Glisse un module, ou touche-le puis utilise les flèches.", place: "{name}, place {n} sur {count}", before: "Placer avant", after: "Placer après" },
  error: "Le changement n’a pas été enregistré. Réessaie.",
};

export const coreModulesEn: typeof coreModulesFr = {
  nutrition: { name: "Meals", desc: "Meals, calories, water and weight." },
  humeur: { name: "Mood", desc: "Your mood each day and what affects it." },
  sommeil: { name: "Sleep", desc: "Your nights, how long and how good." },
  bilan: { name: "Review", desc: "Your week summed up and your next goal." },
  objectifs: { name: "Goals", desc: "Your big goals, like mountains to climb." },
  amis: { name: "Friends", desc: "People close to you, your progress and your challenges. You choose what you show." },
  enabled: "{name}: on.",
  disabled: "{name}: off.",
  disableConfirm: "Turn off {name}? The module and its reminders are hidden. Your data is kept and comes back when you turn it on again.",
  kept: "Turning a module off hides it everywhere, with its reminders. Your data is kept.",
  schema: "This setting will be available once the database is updated.",
  order: { move: "Move", done: "Done", hint: "Drag a module, or tap it and use the arrows.", place: "{name}, place {n} of {count}", before: "Move earlier", after: "Move later" },
  error: "The change was not saved. Try again.",
};

export const coreModulesAr: typeof coreModulesFr = {
  nutrition: { name: "الوجبات", desc: "الوجبات والسعرات والماء والوزن." },
  humeur: { name: "المزاج", desc: "مزاجك اليومي وما يؤثر فيه." },
  sommeil: { name: "النوم", desc: "لياليك ومدتها وجودتها." },
  bilan: { name: "الحصيلة", desc: "ملخص أسبوعك وهدفك التالي." },
  objectifs: { name: "الأهداف", desc: "أهدافك الكبرى كقمم تتسلقها." },
  amis: { name: "الأصدقاء", desc: "أصدقاؤك وتقدمكم وتحدياتكم. أنت تختار ما تُظهره." },
  enabled: "{name}: مفعّل.",
  disabled: "{name}: غير مفعّل.",
  disableConfirm: "إيقاف {name}؟ ستُخفى الوحدة وتذكيراتها. بياناتك محفوظة وتعود عند إعادة التفعيل.",
  kept: "إيقاف وحدة يخفيها في كل مكان مع تذكيراتها. بياناتك محفوظة.",
  schema: "سيتوفر هذا الإعداد بعد تحديث قاعدة البيانات.",
  order: { move: "ترتيب", done: "تم", hint: "اسحب وحدة، أو المسها ثم استعمل السهمين.", place: "{name}، المكان {n} من {count}", before: "قدّمها", after: "أخّرها" },
  error: "لم يُحفظ التغيير. حاول مرة أخرى.",
};
