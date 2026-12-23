import type { Language } from "@/lib/language";

/** The proposed skills: their steps, how hard they are, what to master first, and a guide for each step. */

type Text = Record<Language, string>;
/** [how to do it, what to avoid, exercises that help] */
type Guide = Record<Language, readonly [string, string, string]>;
export type SkillPreset = {
  name: Text;
  measure: "hold" | "reps";
  level: "beginner" | "intermediate" | "advanced";
  needs: Text;
  steps: Record<Language, readonly string[]>;
  guides: readonly Guide[];
};

const LEVER_STEPS = {
  fr: ["Groupé", "Groupé avancé", "Une jambe", "Complet"],
  en: ["Tuck", "Advanced tuck", "One-leg", "Full"],
  ar: ["مضموم", "مضموم متقدم", "ساق واحدة", "كامل"],
} as const;

export const SKILL_PRESETS: Record<string, SkillPreset> = {
  l_sit: {
    name: { fr: "L-Sit", en: "L-Sit", ar: "إل-سِت" }, measure: "hold", level: "beginner",
    needs: { fr: "Tenir 20 s en appui, bras tendus", en: "Hold a straight-arm support for 20 s", ar: "ارتكاز بذراعين ممدودتين 20 ث" },
    steps: {
      fr: ["Appui groupé", "L-Sit groupé", "L-Sit une jambe", "L-Sit complet"],
      en: ["Tuck support", "Tuck L-Sit", "One-leg L-Sit", "Full L-Sit"],
      ar: ["ارتكاز مضموم", "إل-سِت مضموم", "إل-سِت بساق واحدة", "إل-سِت كامل"],
    },
    guides: [
      { fr: ["Bras tendus sur des barres ou au sol, pousse les épaules vers le bas et décolle les pieds, genoux pliés.", "Épaules remontées vers les oreilles, coudes pliés.", "Appui sur barres, dips, gainage creux"],
        en: ["Arms straight on bars or the floor, push the shoulders down and lift your feet, knees bent.", "Shoulders up by the ears, bent elbows.", "Support hold, dips, hollow hold"],
        ar: ["ذراعان ممدودتان على المتوازي أو الأرض، ادفع الكتفين إلى الأسفل وارفع القدمين مع ثني الركبتين.", "رفع الكتفين نحو الأذنين وثني المرفقين.", "ارتكاز على المتوازي، ديبس، ثبات مقعّر"] },
      { fr: ["Monte les genoux à hauteur de hanches, dos droit, et garde les épaules basses.", "Dos très arrondi, bassin qui recule loin derrière les mains.", "Relevés de genoux, appui groupé, compression assise"],
        en: ["Bring the knees to hip height, back straight, and keep the shoulders low.", "A very rounded back, hips drifting far behind the hands.", "Knee raises, tuck support, seated compression"],
        ar: ["ارفع الركبتين إلى مستوى الوركين مع ظهر مستقيم وكتفين منخفضتين.", "تقويس الظهر كثيرًا وابتعاد الحوض خلف اليدين.", "رفع الركبتين، ارتكاز مضموم، ضغط جالسًا"] },
      { fr: ["Depuis le L-Sit groupé, tends une jambe à l’horizontale. Change de jambe à chaque essai.", "Travailler toujours la même jambe, genou tendu à moitié.", "Relevés de jambe assis, étirement des ischio-jambiers"],
        en: ["From the tuck L-Sit, straighten one leg to horizontal. Switch legs on each try.", "Always using the same leg, a half-bent knee.", "Seated leg lifts, hamstring stretch"],
        ar: ["من وضع إل-سِت المضموم، مدّ ساقًا واحدة أفقيًا وبدّل الساق في كل محاولة.", "العمل على الساق نفسها دائمًا وركبة نصف مثنية.", "رفع الساق جالسًا، إطالة خلف الفخذ"] },
      { fr: ["Jambes serrées et tendues à l’horizontale, pointes de pieds loin devant, épaules poussées vers le bas.", "Jambes qui descendent, respiration bloquée.", "Relevés de jambes suspendu, compression assise, étirement des ischio-jambiers"],
        en: ["Legs together, straight and horizontal, toes reaching forward, shoulders pushed down.", "Legs dropping, holding your breath.", "Hanging leg raises, seated compression, hamstring stretch"],
        ar: ["ساقان متلاصقتان وممدودتان أفقيًا، أصابع القدم إلى الأمام والكتفان مدفوعتان إلى الأسفل.", "هبوط الساقين وحبس النفس.", "رفع الساقين معلّقًا، ضغط جالسًا، إطالة خلف الفخذ"] },
    ],
  },
  handstand: {
    name: { fr: "Handstand", en: "Handstand", ar: "الوقوف على اليدين" }, measure: "hold", level: "intermediate",
    needs: { fr: "45 s de gainage et poignets sans douleur", en: "45 s plank and pain-free wrists", ar: "بلانك 45 ث ومعصمان بلا ألم" },
    steps: {
      fr: ["Tenue contre le mur", "Tenue contrôlée contre le mur", "Essais sans mur", "Tenue sans mur"],
      en: ["Wall hold", "Controlled wall handstand", "Freestanding attempts", "Freestanding hold"],
      ar: ["ثبات على الحائط", "وقوف مضبوط على الحائط", "محاولات حرة", "ثبات حر"],
    },
    guides: [
      { fr: ["Ventre face au mur, mains à largeur d’épaules. Pousse fort dans le sol, bras tendus, fessiers et ventre serrés.", "Dos cambré, coudes pliés, tenir jusqu’à ne plus pouvoir redescendre proprement.", "Pompes piquées, marche contre le mur, mobilité des poignets"],
        en: ["Belly to the wall, hands shoulder-width apart. Push hard into the floor, arms straight, glutes and abs tight.", "Arched back, bent elbows, staying up until too tired to come down safely.", "Pike push-ups, wall walks, wrist mobility"],
        ar: ["البطن نحو الحائط واليدان بعرض الكتفين. ادفع الأرض بقوة بذراعين ممدودتين مع شدّ البطن والأرداف.", "تقويس الظهر وثني المرفقين والبقاء حتى التعب الشديد.", "ضغط بايك، المشي على الحائط، مرونة المعصم"] },
      { fr: ["Même position, puis décolle un pied, puis l’autre, une à deux secondes. Corrige l’équilibre avec les doigts.", "Pousser dans le mur avec les pieds, regarder trop loin devant.", "Décollés de pieds au mur, tapes d’épaules, gainage creux"],
        en: ["Same position, then lift one foot, then the other, for a second or two. Balance with your fingers.", "Kicking off the wall, looking too far forward.", "Toe pulls at the wall, shoulder taps, hollow hold"],
        ar: ["الوضعية نفسها، ثم أبعد قدمًا ثم الأخرى ثانية أو ثانيتين، وصحّح التوازن بأصابعك.", "دفع الحائط بالقدمين والنظر بعيدًا إلى الأمام.", "إبعاد القدمين عن الحائط، لمس الكتفين، ثبات مقعّر"] },
      { fr: ["Monte doucement, une jambe après l’autre, dans un espace dégagé. Si tu bascules, tourne sur le côté pour redescendre.", "Lancer trop fort, s’entraîner sans savoir sortir de la position.", "Montées contrôlées, sortie en roue, tenue contre le mur"],
        en: ["Kick up gently, one leg after the other, in a clear space. If you tip over, turn sideways to come down.", "Kicking too hard, training without knowing how to bail.", "Controlled kick-ups, cartwheel exit, wall hold"],
        ar: ["اصعد بهدوء ساقًا بعد أخرى في مكان خالٍ. إذا اختلّ توازنك فاستدر جانبًا للنزول.", "الدفع بقوة زائدة والتدرّب دون معرفة طريقة النزول.", "صعود متحكَّم به، خروج جانبي، ثبات على الحائط"] },
      { fr: ["Corps aligné, épaules actives, regard entre les mains. L’équilibre se joue dans les doigts et les poignets.", "Marcher sur les mains pour se rattraper, relâcher le ventre.", "Essais courts et fréquents, tapes d’épaules au mur, gainage creux"],
        en: ["Body in line, active shoulders, eyes between the hands. Balance comes from the fingers and wrists.", "Walking on the hands to save it, loosening the abs.", "Short frequent tries, wall shoulder taps, hollow hold"],
        ar: ["جسم مستقيم وكتفان نشطتان والنظر بين اليدين. التوازن يأتي من الأصابع والمعصمين.", "المشي على اليدين للتدارك وإرخاء البطن.", "محاولات قصيرة متكررة، لمس الكتفين على الحائط، ثبات مقعّر"] },
    ],
  },
  back_lever: {
    name: { fr: "Back Lever", en: "Back Lever", ar: "باك ليفر" }, measure: "hold", level: "intermediate",
    needs: { fr: "8 tractions et épaules à l’aise en suspension arrière", en: "8 pull-ups and shoulders at ease in a back hang", ar: "8 عقلات وكتفان مرتاحتان في التعلّق الخلفي" },
    steps: LEVER_STEPS,
    guides: [
      { fr: ["Passe les jambes entre les bras, puis descends jusqu’à avoir le dos à l’horizontale, genoux contre la poitrine.", "Descendre vite, plier les coudes, forcer si l’épaule ou le coude fait mal.", "Suspension arrière, rotations groupées à la barre"],
        en: ["Pass your legs through your arms, then lower until the back is horizontal, knees to the chest.", "Dropping fast, bending the elbows, pushing through shoulder or elbow pain.", "German hang, tucked skin the cat"],
        ar: ["مرّر الساقين بين الذراعين ثم انزل حتى يصبح الظهر أفقيًا والركبتان نحو الصدر.", "النزول بسرعة وثني المرفقين والاستمرار مع ألم في الكتف أو المرفق.", "تعلّق خلفي، دوران مضموم على العارضة"] },
      { fr: ["Éloigne les cuisses du ventre jusqu’à l’angle droit, dos plat, bras tendus.", "Dos rond, bassin plus haut que les épaules.", "Rotations à la barre, descentes lentes groupées"],
        en: ["Move the thighs away from the belly to a right angle, flat back, straight arms.", "Rounded back, hips higher than the shoulders.", "Skin the cat, slow tucked negatives"],
        ar: ["أبعد الفخذين عن البطن حتى زاوية قائمة مع ظهر مسطّح وذراعين ممدودتين.", "تقويس الظهر وارتفاع الحوض فوق الكتفين.", "دوران على العارضة، نزول بطيء مضموم"] },
      { fr: ["Tends une jambe dans l’alignement du dos, garde l’autre pliée. Alterne les jambes.", "Bassin qui tourne, jambe tendue trop basse.", "Descentes lentes une jambe, extensions lombaires au sol"],
        en: ["Straighten one leg in line with the back, keep the other bent. Alternate legs.", "Twisting hips, the straight leg hanging low.", "One-leg negatives, superman hold"],
        ar: ["مدّ ساقًا على استقامة الظهر وأبقِ الأخرى مثنية، وبدّل بينهما.", "دوران الحوض وهبوط الساق الممدودة.", "نزول بطيء بساق واحدة، تمرين سوبرمان"] },
      { fr: ["Corps droit et parallèle au sol, fessiers serrés, bras tendus.", "Se cambrer pour tenir plus longtemps, plier les coudes.", "Descentes lentes jambes tendues, version jambes écartées"],
        en: ["Body straight and parallel to the floor, glutes tight, arms straight.", "Arching to last longer, bending the elbows.", "Slow straight-leg negatives, straddle version"],
        ar: ["جسم مستقيم وموازٍ للأرض مع شدّ الأرداف وذراعين ممدودتين.", "تقويس الظهر للصمود أكثر وثني المرفقين.", "نزول بطيء بساقين ممدودتين، نسخة الساقين المتباعدتين"] },
    ],
  },
  muscle_up: {
    name: { fr: "Muscle-up", en: "Muscle-up", ar: "ماسل أب" }, measure: "reps", level: "advanced",
    needs: { fr: "10 tractions et 10 dips stricts", en: "10 strict pull-ups and 10 strict dips", ar: "10 عقلات و10 ديبس مضبوطة" },
    steps: {
      fr: ["Tractions explosives", "Transition assistée", "Muscle-up négatif", "Muscle-up strict"],
      en: ["Explosive pull-ups", "Assisted transition", "Negative muscle-up", "Strict muscle-up"],
      ar: ["عقلة انفجارية", "انتقال بمساعدة", "ماسل أب سلبي", "ماسل أب مضبوط"],
    },
    guides: [
      { fr: ["Tire le plus vite possible et amène la barre au bas de la poitrine. Repose-toi bien entre les séries.", "Finir au menton, enchaîner fatigué et perdre la vitesse.", "Tractions poitrine à la barre, tractions lestées légères"],
        en: ["Pull as fast as you can and bring the bar to the lower chest. Rest well between sets.", "Stopping at the chin, going on tired and losing speed.", "Chest-to-bar pull-ups, light weighted pull-ups"],
        ar: ["اسحب بأقصى سرعة حتى تصل العارضة إلى أسفل الصدر واسترح جيدًا بين المجموعات.", "التوقف عند الذقن والمتابعة مع التعب وفقدان السرعة.", "عقلة حتى الصدر، عقلة بوزن خفيف"] },
      { fr: ["Avec un élastique ou les pieds au sol sur une barre basse, passe les coudes au-dessus de la barre d’un geste continu.", "Passer un coude après l’autre, élastique mal fixé.", "Dips à la barre, rowing à la barre basse"],
        en: ["With a band, or feet on the floor at a low bar, bring the elbows over the bar in one motion.", "One elbow before the other, a badly fixed band.", "Straight-bar dips, low-bar rows"],
        ar: ["بشريط مطاطي أو بقدمين على الأرض عند عارضة منخفضة، مرّر المرفقين فوق العارضة بحركة واحدة.", "تمرير مرفق قبل الآخر وشريط غير مثبّت جيدًا.", "ديبس على العارضة، سحب على عارضة منخفضة"] },
      { fr: ["Pars en appui au-dessus de la barre et descends en 3 à 5 secondes, surtout au moment de la transition.", "Se laisser tomber sous la barre, coudes écartés.", "Dips profonds à la barre, tractions lentes"],
        en: ["Start in support above the bar and lower in 3 to 5 seconds, above all through the transition.", "Dropping under the bar, flaring the elbows.", "Deep bar dips, slow pull-ups"],
        ar: ["ابدأ مرتكزًا فوق العارضة وانزل خلال 3 إلى 5 ثوانٍ خاصة عند الانتقال.", "السقوط تحت العارضة وتباعد المرفقين.", "ديبس عميق على العارضة، عقلة بطيئة"] },
      { fr: ["Tire haut, bascule la poitrine au-dessus de la barre, puis pousse bras tendus. Peu de répétitions, mais propres.", "Balancer les jambes, passer un bras avant l’autre.", "Tractions explosives, muscle-up négatif, dips à la barre"],
        en: ["Pull high, roll the chest over the bar, then press to straight arms. Few reps, but clean.", "Swinging the legs, one arm over before the other.", "Explosive pull-ups, negative muscle-ups, bar dips"],
        ar: ["اسحب عاليًا ثم مرّر الصدر فوق العارضة وادفع حتى تمتد الذراعان. تكرارات قليلة لكن نظيفة.", "أرجحة الساقين وتمرير ذراع قبل الأخرى.", "عقلة انفجارية، ماسل أب سلبي، ديبس على العارضة"] },
    ],
  },
  front_lever: {
    name: { fr: "Front Lever", en: "Front Lever", ar: "فرونت ليفر" }, measure: "hold", level: "advanced",
    needs: { fr: "10 tractions strictes et 30 s de gainage creux", en: "10 strict pull-ups and a 30 s hollow hold", ar: "10 عقلات مضبوطة وثبات مقعّر 30 ث" },
    steps: LEVER_STEPS,
    guides: [
      { fr: ["Suspendu bras tendus, tire les omoplates vers le bas et monte le dos à l’horizontale, genoux contre la poitrine.", "Plier les coudes, laisser le bassin tomber.", "Tractions des omoplates, relevés de genoux suspendu"],
        en: ["Hang with straight arms, pull the shoulder blades down and raise the back to horizontal, knees to the chest.", "Bending the elbows, letting the hips drop.", "Scapular pull-ups, hanging knee raises"],
        ar: ["تعلّق بذراعين ممدودتين، اسحب لوحي الكتف إلى الأسفل وارفع الظهر أفقيًا والركبتان نحو الصدر.", "ثني المرفقين وهبوط الحوض.", "عقلة لوحي الكتف، رفع الركبتين معلّقًا"] },
      { fr: ["Ouvre les hanches à angle droit, dos plat, bras tendus.", "Dos rond, tête rentrée.", "Rowing en position groupée, montées lentes à la barre"],
        en: ["Open the hips to a right angle, flat back, straight arms.", "Rounded back, tucked head.", "Tuck front lever rows, slow raises"],
        ar: ["افتح الوركين حتى زاوية قائمة مع ظهر مسطّح وذراعين ممدودتين.", "تقويس الظهر وضمّ الرأس.", "سحب في الوضع المضموم، رفع بطيء على العارضة"] },
      { fr: ["Tends une jambe dans l’alignement du corps, l’autre reste pliée. Alterne les jambes.", "Bassin qui tourne, épaules qui remontent.", "Descentes lentes une jambe, gainage creux"],
        en: ["Straighten one leg in line with the body, the other stays bent. Alternate legs.", "Twisting hips, shoulders creeping up.", "One-leg negatives, hollow hold"],
        ar: ["مدّ ساقًا على استقامة الجسم والأخرى مثنية، وبدّل بينهما.", "دوران الحوض وارتفاع الكتفين.", "نزول بطيء بساق واحدة، ثبات مقعّر"] },
      { fr: ["Corps droit et parallèle au sol, fessiers serrés, pousse la barre vers les hanches.", "Se casser aux hanches, plier les bras.", "Descentes lentes jambes tendues, version jambes écartées"],
        en: ["Body straight and parallel to the floor, glutes tight, push the bar towards the hips.", "Bending at the hips, bending the arms.", "Slow straight-leg negatives, straddle version"],
        ar: ["جسم مستقيم وموازٍ للأرض مع شدّ الأرداف ودفع العارضة نحو الوركين.", "الانثناء عند الوركين وثني الذراعين.", "نزول بطيء بساقين ممدودتين، نسخة الساقين المتباعدتين"] },
    ],
  },
  planche: {
    name: { fr: "Planche", en: "Planche", ar: "بلانش" }, measure: "hold", level: "advanced",
    needs: { fr: "15 dips, 20 pompes et poignets sans douleur", en: "15 dips, 20 push-ups and pain-free wrists", ar: "15 ديبس و20 ضغطًا ومعصمان بلا ألم" },
    steps: {
      fr: ["Appui penché en avant", "Planche groupée", "Groupée avancée", "Écartée ou complète"],
      en: ["Planche lean", "Tuck planche", "Advanced tuck", "Straddle / full"],
      ar: ["ميل البلانش", "بلانش مضمومة", "مضمومة متقدمة", "متباعدة / كاملة"],
    },
    guides: [
      { fr: ["En position de pompe, avance les épaules devant les mains, coudes verrouillés, haut du dos arrondi.", "Plier les coudes, creuser le dos, négliger l’échauffement des poignets.", "Pompes penchées en avant, mobilité des poignets"],
        en: ["From a push-up position, move the shoulders ahead of the hands, elbows locked, upper back rounded.", "Bending the elbows, sagging back, skipping the wrist warm-up.", "Pseudo planche push-ups, wrist mobility"],
        ar: ["من وضع الضغط، قدّم الكتفين أمام اليدين مع قفل المرفقين وتقويس أعلى الظهر.", "ثني المرفقين وهبوط الظهر وإهمال إحماء المعصمين.", "ضغط مائل إلى الأمام، مرونة المعصم"] },
      { fr: ["Penche-toi en avant jusqu’à décoller les pieds, genoux contre la poitrine, bras tendus.", "Sauter dans la position, plier les coudes.", "Appui penché, posture du corbeau, appui groupé"],
        en: ["Lean forward until the feet lift, knees to the chest, arms straight.", "Jumping into it, bending the elbows.", "Planche lean, crow pose, tuck support"],
        ar: ["مِل إلى الأمام حتى ترتفع القدمان والركبتان نحو الصدر بذراعين ممدودتين.", "القفز إلى الوضعية وثني المرفقين.", "ميل البلانش، وضعية الغراب، ارتكاز مضموم"] },
      { fr: ["Éloigne les genoux de la poitrine, dos à l’horizontale. Il faut avancer un peu plus les épaules.", "Bassin trop haut, épaules relâchées.", "Pompes en planche groupée, tenue avec élastique"],
        en: ["Move the knees away from the chest, back horizontal. The shoulders must lean a little further.", "Hips too high, loose shoulders.", "Tuck planche push-ups, band-assisted hold"],
        ar: ["أبعد الركبتين عن الصدر مع ظهر أفقي، وقدّم الكتفين قليلًا أكثر.", "حوض مرتفع جدًا وكتفان مرتخيتان.", "ضغط بلانش مضمومة، ثبات بمساعدة شريط"] },
      { fr: ["Tends les jambes, écartées d’abord, puis serrées, corps parallèle au sol.", "Cambrer le dos, forcer malgré une douleur au poignet ou au coude.", "Tenue avec élastique, descentes lentes, groupée avancée"],
        en: ["Straighten the legs, apart first, then together, body parallel to the floor.", "Arching the back, pushing through wrist or elbow pain.", "Band-assisted hold, slow negatives, advanced tuck"],
        ar: ["مدّ الساقين متباعدتين أولًا ثم متلاصقتين مع جسم موازٍ للأرض.", "تقويس الظهر والاستمرار مع ألم في المعصم أو المرفق.", "ثبات بمساعدة شريط، نزول بطيء، مضمومة متقدمة"] },
    ],
  },
};

/** The guide of a step, only while the step still carries its proposed name: a renamed step is the person's own. */
export function stepGuide(skillKey: string, index: number, stepName: string, language: Language) {
  const preset = Object.hasOwn(SKILL_PRESETS, skillKey) ? SKILL_PRESETS[skillKey] : undefined;
  if (!preset || !Object.values(preset.steps).some((steps) => steps[index] === stepName)) return null;
  const guide = preset.guides[index]?.[language];
  return guide ? { how: guide[0], avoid: guide[1], help: guide[2] } : null;
}
