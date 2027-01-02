export const CDN = "https://cdn.muapi.ai/influencer";

export const INFLUENCER_MODEL = "nano-banana-pro";

export const ASPECT_RATIOS = ["3:4", "1:1", "9:16", "16:9"];

export const TABS_CONFIG = {
  face: {
    label: "Face",
    subcategories: [
      {
        id: "character_type",
        label: "Character Type",
        options: [
          { id: "human", label: "Human", img: `${CDN}/character_type_human.webp`, promptVal: "human features" },
          { id: "elf", label: "Elf", img: `${CDN}/character_type_elf.webp`, promptVal: "elf with pointed ears" },
          { id: "alien", label: "Alien", img: `${CDN}/character_type_alien.webp`, promptVal: "alien creature" },
          { id: "amphibian", label: "Amphibian", img: `${CDN}/character_type_amphibian.webp`, promptVal: "amphibian humanoid" },
          { id: "reptile", label: "Reptile", img: `${CDN}/character_type_reptile.webp`, promptVal: "reptilian creature" },
          { id: "mantis", label: "Mantis", img: `${CDN}/character_type_mantis.webp`, promptVal: "mantis hybrid character" },
          { id: "bee", label: "Bee", img: `${CDN}/character_type_bee.webp`, promptVal: "bee insect hybrid character" },
          { id: "octopus", label: "Octopus", img: `${CDN}/character_type_octopus.webp`, promptVal: "aquatic octopus hybrid" },
          { id: "crocodile", label: "Crocodile", img: `${CDN}/character_type_crocodile.webp`, promptVal: "crocodile humanoid" },
          { id: "iguana", label: "Iguana", img: `${CDN}/character_type_iguana.webp`, promptVal: "iguana humanoid" },
          { id: "lizard", label: "Lizard", img: `${CDN}/character_type_lizard.webp`, promptVal: "lizard humanoid" },
          { id: "rhinoceros_beetle", label: "Beetle", img: `${CDN}/character_type_rhinoceros_beetle.webp`, promptVal: "rhinoceros beetle humanoid" },
          { id: "ant", label: "Ant", img: `${CDN}/character_type_ant.webp`, promptVal: "ant hybrid character" },
        ],
      },
      {
        id: "gender",
        label: "Gender",
        options: [
          { id: "female", label: "Female", img: `${CDN}/gender_female.webp`, promptVal: "female" },
          { id: "male", label: "Male", img: `${CDN}/gender_male.webp`, promptVal: "male" },
          { id: "non_binary", label: "Non-binary", img: `${CDN}/gender_non_binary.webp`, promptVal: "non-binary character" },
          { id: "trans_man", label: "Trans Man", img: `${CDN}/gender_trans_man.webp`, promptVal: "transgender man" },
          { id: "trans_woman", label: "Trans Woman", img: `${CDN}/gender_trans_woman.webp`, promptVal: "transgender woman" },
        ],
      },
      {
        id: "ethnicity_origin_base",
        label: "Ethnicity / Origin",
        options: [
          { id: "african", label: "African", img: `${CDN}/ethnicity_origin_base_african.webp`, promptVal: "african heritage" },
          { id: "asian", label: "Asian", img: `${CDN}/ethnicity_origin_base_recreate_in_east_asian_supermodel__korea.webp`, promptVal: "East Asian supermodel, Korean K-Pop Idol phenotype" },
          { id: "european", label: "European", img: `${CDN}/ethnicity_origin_base_scandinavian_supermodel.webp`, promptVal: "Scandinavian Supermodel" },
          { id: "indian", label: "Indian", img: `${CDN}/ethnicity_origin_base_indian.webp`, promptVal: "south asian indian heritage" },
          { id: "middle_eastern", label: "Middle Eastern", img: `${CDN}/ethnicity_origin_base_middle_eastern.webp`, promptVal: "middle eastern heritage" },
          { id: "mixed", label: "Mixed", img: `${CDN}/ethnicity_origin_base_mixed.webp`, promptVal: "multiracial mixed heritage" },
        ],
      },
      {
        id: "eye_color",
        label: "Eye Color",
        options: [
          { id: "eye_blue", label: "Blue", img: `${CDN}/eye_color_eye_blue.webp`, promptVal: "striking blue eyes" },
          { id: "eye_brown", label: "Brown", img: `${CDN}/eye_color_eye_brown.webp`, promptVal: "warm brown eyes" },
          { id: "eye_green", label: "Green", img: `${CDN}/eye_color_eye_green.webp`, promptVal: "emerald green eyes" },
          { id: "eye_amber", label: "Amber", img: `${CDN}/eye_color_eye_amber.webp`, promptVal: "amber eyes" },
          { id: "eye_grey", label: "Grey", img: `${CDN}/eye_color_eye_grey.webp`, promptVal: "grey eyes" },
          { id: "eye_red", label: "Red", img: `${CDN}/eye_color_eye_red.webp`, promptVal: "red eyes" },
          { id: "eye_purple", label: "Purple", img: `${CDN}/eye_color_eye_purple.webp`, promptVal: "violet purple eyes" },
          { id: "eye_black", label: "Black", img: `${CDN}/eye_color_eye_black.webp`, promptVal: "black eyes" },
          { id: "eye_deep_brown", label: "Deep Brown", img: `${CDN}/eye_color_eye_deep_brown.webp`, promptVal: "deep dark brown eyes" },
          { id: "eye_white", label: "White", img: `${CDN}/eye_color_eye_white.webp`, promptVal: "white eyes" },
          { id: "eye_black_void", label: "Solid Black", img: `${CDN}/eye_color_eye_black_void.webp`, promptVal: "solid black void eyes" },
          { id: "eye_white_void", label: "Blind / Empty", img: `${CDN}/eye_color_eye_white_void.webp`, promptVal: "blind empty white eyes" },
        ],
      },
      {
        id: "eyes_type",
        label: "Eye Type",
        options: [
          { id: "eyes_human", label: "Human", img: `${CDN}/eyes_type_eyes_human.webp`, promptVal: "normal human eyes" },
          { id: "eyes_reptile", label: "Reptile", img: `${CDN}/eyes_type_eyes_reptile.webp`, promptVal: "reptile slit-pupil eyes" },
          { id: "eyes_mechanical", label: "Mechanical", img: `${CDN}/eyes_type_eyes_mechanical.webp`, promptVal: "mechanical cyborg eyes" },
        ],
      },
      {
        id: "eyes_details",
        label: "Eye Features",
        options: [
          { id: "eyes_different_colors", label: "Heterochromia", img: `${CDN}/eyes_details_eyes_different_colors.webp`, promptVal: "heterochromia different eye colors" },
          { id: "eyes_blind", label: "Blind Eye", img: `${CDN}/eyes_details_eyes_blind.webp`, promptVal: "one cloudy blind eye" },
          { id: "eyes_scarred", label: "Scarred Eye", img: `${CDN}/eyes_details_eyes_scarred.webp`, promptVal: "scar running across one eye" },
          { id: "eyes_glowing", label: "Glowing Eye", img: `${CDN}/eyes_details_eyes_glowing.webp`, promptVal: "glowing magical eyes" },
        ],
      },
      {
        id: "mouth",
        label: "Mouth & Teeth",
        options: [
          { id: "mouth_small", label: "Small Mouth", img: `${CDN}/mouth_mouth_small.webp`, promptVal: "small delicate mouth" },
          { id: "mouth_large", label: "Large Mouth", img: `${CDN}/mouth_mouth_large.webp`, promptVal: "wide expressive mouth" },
          { id: "mouth_no_teeth", label: "No Teeth", img: `${CDN}/mouth_mouth_no_teeth.webp`, promptVal: "no visible teeth" },
          { id: "mouth_different_teeth", label: "Unique Teeth", img: `${CDN}/mouth_mouth_different_teeth.webp`, promptVal: "unusual tooth structure" },
          { id: "mouth_sharp_teeth", label: "Sharp Teeth", img: `${CDN}/mouth_mouth_sharp_teeth.webp`, promptVal: "sharp predatory fangs" },
          { id: "mouth_forked_tongue", label: "Forked Tongue", img: `${CDN}/mouth_mouth_forked_tongue.webp`, promptVal: "reptilian forked tongue" },
          { id: "mouth_two_tongues", label: "Two Tongues", img: `${CDN}/mouth_mouth_two_tongues.webp`, promptVal: "two separate tongues" },
        ],
      },
      {
        id: "ears",
        label: "Ears",
        options: [
          { id: "ears_human", label: "Human", img: `${CDN}/ears_ears_human.webp`, promptVal: "normal human ears" },
          { id: "ears_elf", label: "Elf Ears", img: `${CDN}/ears_ears_elf.webp`, promptVal: "pointed elf ears" },
          { id: "ears_no", label: "No Ears", img: `${CDN}/ears_ears_no.webp`, promptVal: "no visible ears" },
          { id: "ears_wings", label: "Wing Ears", img: `${CDN}/ears_ears_wings.webp`, promptVal: "wing ears" },
        ],
      },
      {
        id: "horns",
        label: "Horns",
        options: [
          { id: "small_horns", label: "Small Horns", img: `${CDN}/horns_small_horns.webp`, promptVal: "small horns on forehead" },
          { id: "big_horns", label: "Big Horns", img: `${CDN}/horns_big_horns.webp`, promptVal: "large curved horns" },
          { id: "antlers", label: "Antlers", img: `${CDN}/horns_antlers.webp`, promptVal: "deer antlers on head" },
        ],
      },
      {
        id: "skin_conditions",
        label: "Skin Conditions",
        options: [
          { id: "condition_vitiligo", label: "Vitiligo", img: `${CDN}/skin_conditions_condition_vitiligo.webp`, promptVal: "vitiligo skin condition" },
          { id: "condition_pigmentation", label: "Pigmentation", img: `${CDN}/skin_conditions_condition_pigmentation.webp`, promptVal: "hyperpigmentation" },
          { id: "condition_freckles", label: "Freckles", img: `${CDN}/skin_conditions_condition_freckles.webp`, promptVal: "freckled skin" },
          { id: "condition_birthmarks", label: "Birthmarks", img: `${CDN}/skin_conditions_condition_birthmarks.webp`, promptVal: "visible birthmarks" },
          { id: "condition_scars", label: "Scars", img: `${CDN}/skin_conditions_condition_scars.webp`, promptVal: "scarred skin" },
          { id: "condition_burns", label: "Burns", img: `${CDN}/skin_conditions_condition_burns.webp`, promptVal: "burn marks on skin" },
          { id: "condition_albinism", label: "Albinism", img: `${CDN}/skin_conditions_condition_albinism.webp`, promptVal: "albinism pale white skin" },
          { id: "condition_cracked", label: "Cracked Skin", img: `${CDN}/skin_conditions_condition_cracked.webp`, promptVal: "cracked dry skin texture" },
          { id: "condition_wrinkled", label: "Wrinkled", img: `${CDN}/skin_conditions_condition_wrinkled.webp`, promptVal: "wrinkled aged skin" },
        ],
      },
    ],
  },
  body: {
    label: "Body",
    subcategories: [
      {
        id: "face_skin_material",
        label: "Face Skin Material",
        options: [
          { id: "face_skin_human", label: "Human Skin", img: `${CDN}/face_skin_material_face_skin_human.webp`, promptVal: "smooth human skin" },
          { id: "face_skin_scales", label: "Scales", img: `${CDN}/face_skin_material_face_skin_scales.webp`, promptVal: "shimmering scales" },
          { id: "face_skin_fur", label: "Fur", img: `${CDN}/face_skin_material_face_skin_fur.webp`, promptVal: "soft fur covered face" },
          { id: "face_skin_amphibian", label: "Amphibian", img: `${CDN}/face_skin_material_face_skin_amphibian.webp`, promptVal: "smooth moist amphibian skin" },
          { id: "face_skin_fish", label: "Fish Skin", img: `${CDN}/face_skin_material_face_skin_fish.webp`, promptVal: "iridescent fish scale skin" },
          { id: "face_skin_metallic", label: "Metallic", img: `${CDN}/face_skin_material_face_skin_metallic.webp`, promptVal: "polished metallic skin" },
        ],
      },
      {
        id: "face_surface_pattern",
        label: "Skin Pattern",
        options: [
          { id: "face_pattern_solid", label: "Solid", img: `${CDN}/face_surface_pattern_face_pattern_solid.webp`, promptVal: "solid color skin" },
          { id: "face_pattern_stripes", label: "Stripes", img: `${CDN}/face_surface_pattern_face_pattern_stripes.webp`, promptVal: "exotic striped skin pattern" },
          { id: "face_pattern_spots", label: "Spots", img: `${CDN}/face_surface_pattern_face_pattern_spots.webp`, promptVal: "dappled spotted skin" },
          { id: "face_pattern_chess", label: "Chess", img: `${CDN}/face_surface_pattern_face_pattern_chess.webp`, promptVal: "checkerboard skin pattern" },
          { id: "face_pattern_veins", label: "Veins", img: `${CDN}/face_surface_pattern_face_pattern_veins.webp`, promptVal: "translucent skin with neon veins" },
          { id: "face_pattern_gradient", label: "Gradient", img: `${CDN}/face_surface_pattern_face_pattern_gradient.webp`, promptVal: "gradient skin coloring" },
          { id: "face_pattern_giraffe", label: "Giraffe", img: `${CDN}/face_surface_pattern_face_pattern_giraffe.webp`, promptVal: "giraffe print skin markings" },
        ],
      },
      {
        id: "body_type",
        label: "Body Type",
        options: [
          { id: "body_slim", label: "Slim", img: `${CDN}/body_type_body_slim.webp`, promptVal: "slim slender physique" },
          { id: "body_lean", label: "Lean", img: `${CDN}/body_type_body_lean.webp`, promptVal: "lean toned physique" },
          { id: "body_athletic", label: "Athletic", img: `${CDN}/body_type_body_athletic.webp`, promptVal: "fit athletic body" },
          { id: "body_muscular", label: "Muscular", img: `${CDN}/body_type_body_muscular.webp`, promptVal: "strong muscular build" },
          { id: "body_curvy", label: "Curvy", img: `${CDN}/body_type_body_curvy.webp`, promptVal: "curvy body type" },
          { id: "body_heavy", label: "Heavy", img: `${CDN}/body_type_body_heavy.webp`, promptVal: "heavy set build" },
          { id: "body_skinny", label: "Skinny", img: `${CDN}/body_type_body_skinny.webp`, promptVal: "very skinny thin build" },
        ],
      },
      {
        id: "left_arm",
        label: "Left Arm",
        options: [
          { id: "left_arm_normal", label: "Normal", img: `${CDN}/left_arm_left_arm_normal.webp`, promptVal: "normal left arm" },
          { id: "left_arm_cute", label: "Cute Prosthetic", img: `${CDN}/left_arm_make_left_arm_stylish_pink_prosthetic_wi.webp`, promptVal: "stylish pink prosthetic left arm with cute stickers" },
          { id: "left_arm_robotic", label: "Robotic", img: `${CDN}/left_arm_left_arm_robotic.webp`, promptVal: "robotic left arm" },
          { id: "left_arm_prosthetic", label: "Prosthetic", img: `${CDN}/left_arm_left_arm_prosthetic.webp`, promptVal: "prosthetic left arm" },
          { id: "left_arm_mechanical", label: "Mechanical", img: `${CDN}/left_arm_left_arm_mechanical.webp`, promptVal: "mechanical left arm" },
          { id: "left_arm_none", label: "None", img: `${CDN}/left_arm_left_arm_none.webp`, promptVal: "no left arm" },
        ],
      },
      {
        id: "right_arm",
        label: "Right Arm",
        options: [
          { id: "right_arm_normal", label: "Normal", img: `${CDN}/right_arm_right_arm_normal.webp`, promptVal: "normal right arm" },
          { id: "right_arm_cute", label: "Cute Prosthetic", img: `${CDN}/right_arm_make_right_arm_stylish_pink_prosthetic_w.webp`, promptVal: "stylish pink prosthetic right arm with cute stickers" },
          { id: "right_arm_robotic", label: "Robotic", img: `${CDN}/right_arm_right_arm_robotic.webp`, promptVal: "robotic right arm" },
          { id: "right_arm_prosthetic", label: "Prosthetic", img: `${CDN}/right_arm_right_arm_prosthetic.webp`, promptVal: "prosthetic right arm" },
          { id: "right_arm_mechanical", label: "Mechanical", img: `${CDN}/right_arm_right_arm_mechanical.webp`, promptVal: "mechanical right arm" },
          { id: "right_arm_none", label: "None", img: `${CDN}/right_arm_right_arm_none.webp`, promptVal: "no right arm" },
        ],
      },
      {
        id: "left_leg",
        label: "Left Leg",
        options: [
          { id: "left_leg_normal", label: "Normal", img: `${CDN}/left_leg_left_leg_normal.webp`, promptVal: "normal left leg" },
          { id: "left_leg_cute", label: "Cute Prosthetic", img: `${CDN}/left_leg_make_left_leg_stylish_pink_prosthetic_wi.webp`, promptVal: "stylish pink prosthetic left leg with cute stickers" },
          { id: "left_leg_robotic", label: "Robotic", img: `${CDN}/left_leg_left_leg_robotic.webp`, promptVal: "robotic left leg" },
          { id: "left_leg_prosthetic", label: "Prosthetic", img: `${CDN}/left_leg_left_leg_prosthetic.webp`, promptVal: "prosthetic left leg" },
          { id: "left_leg_mechanical", label: "Mechanical", img: `${CDN}/left_leg_left_leg_mechanical.webp`, promptVal: "mechanical left leg" },
          { id: "left_leg_none", label: "None", img: `${CDN}/left_leg_left_leg_none.webp`, promptVal: "no left leg" },
        ],
      },
      {
        id: "right_leg",
        label: "Right Leg",
        options: [
          { id: "right_leg_normal", label: "Normal", img: `${CDN}/right_leg_right_leg_normal.webp`, promptVal: "normal right leg" },
          { id: "right_leg_cute", label: "Cute Prosthetic", img: `${CDN}/right_leg_make_right_leg_stylish_pink_prosthetic_w.webp`, promptVal: "stylish pink prosthetic right leg with cute stickers" },
          { id: "right_leg_robotic", label: "Robotic", img: `${CDN}/right_leg_right_leg_robotic.webp`, promptVal: "robotic right leg" },
          { id: "right_leg_prosthetic", label: "Prosthetic", img: `${CDN}/right_leg_right_leg_prosthetic.webp`, promptVal: "prosthetic right leg" },
          { id: "right_leg_mechanical", label: "Mechanical", img: `${CDN}/right_leg_right_leg_mechanical.webp`, promptVal: "mechanical right leg" },
          { id: "right_leg_none", label: "None", img: `${CDN}/right_leg_right_leg_none.webp`, promptVal: "no right leg" },
        ],
      },
    ],
  },
  style: {
    label: "Style",
    subcategories: [
      {
        id: "hair",
        label: "Hair / Head Growth",
        options: [
          { id: "hair_bald", label: "Bald", img: `${CDN}/hair_hair_bald.webp`, promptVal: "bald head" },
          { id: "hair_short", label: "Short Hair", img: `${CDN}/hair_hair_short.webp`, promptVal: "short hair" },
          { id: "hair_long", label: "Long Hair", img: `${CDN}/hair_hair_long.webp`, promptVal: "long flowing hair" },
          { id: "hair_afro", label: "Afro", img: `${CDN}/hair_hair_afro.webp`, promptVal: "afro hairstyle" },
          { id: "hair_punk", label: "Punk", img: `${CDN}/hair_hair_punk.webp`, promptVal: "punk mohawk hairstyle" },
          { id: "hair_fur", label: "Fur / Mane", img: `${CDN}/hair_hair_fur.webp`, promptVal: "fur mane on head" },
          { id: "hair_tentacles", label: "Tentacles", img: `${CDN}/hair_hair_tentacles.webp`, promptVal: "tentacles as hair" },
          { id: "hair_spines", label: "Spines", img: `${CDN}/hair_hair_spines.webp`, promptVal: "spines as hair" },
        ],
      },
      {
        id: "accessories",
        label: "Accessories & Markings",
        options: [
          { id: "accessory_tattoos", label: "Tattoos", img: `${CDN}/accessories_accessory_tattoos.webp`, promptVal: "covered in tattoos" },
          { id: "accessory_piercing", label: "Piercings", img: `${CDN}/accessories_accessory_piercing.webp`, promptVal: "multiple piercings" },
          { id: "accessory_scarification", label: "Scarification", img: `${CDN}/accessories_accessory_scarification.webp`, promptVal: "ritual scarification marks" },
          { id: "accessory_symbols", label: "Symbols / Markings", img: `${CDN}/accessories_accessory_symbols.webp`, promptVal: "symbolic tribal markings" },
          { id: "accessory_cyber", label: "Cyber Markings", img: `${CDN}/accessories_accessory_cyber.webp`, promptVal: "cyberpunk circuit markings" },
        ],
      },
      {
        id: "rendering_style",
        label: "Rendering Style",
        options: [
          { id: "style_hyper_realistic", label: "Hyper-Realistic", img: `${CDN}/character_type_human.webp`, promptVal: "hyper-realistic 8k photograph" },
          { id: "style_anime", label: "Anime", img: `${CDN}/character_type_elf.webp`, promptVal: "anime art style" },
          { id: "style_cartoon", label: "Cartoon", img: `${CDN}/character_type_mantis.webp`, promptVal: "cartoon illustration style" },
          { id: "style_2d", label: "2D Illustration", img: `${CDN}/character_type_alien.webp`, promptVal: "2D flat illustration style" },
        ],
      },
    ],
  },
};

export function createDefaultSelections() {
  const init = {};
  Object.values(TABS_CONFIG).forEach((tab) => {
    tab.subcategories.forEach((sub) => {
      if (sub.options?.length > 0) {
        init[sub.id] = sub.options[0].id;
      }
    });
  });
  return init;
}

export function shuffleSelections(randomFn = Math.random) {
  const next = {};
  Object.values(TABS_CONFIG).forEach((tab) => {
    tab.subcategories.forEach((sub) => {
      if (sub.options?.length > 0) {
        next[sub.id] = sub.options[Math.floor(randomFn() * sub.options.length)].id;
      }
    });
  });
  return next;
}

export function buildInfluencerPrompt(selectedOptions = {}, customPrompt = "") {
  const parts = [];
  Object.values(TABS_CONFIG).forEach((tab) => {
    tab.subcategories.forEach((sub) => {
      const opt = sub.options.find((o) => o.id === selectedOptions[sub.id]);
      if (opt?.promptVal) parts.push(opt.promptVal);
    });
  });
  let prompt =
    "Ultra-realistic professional portrait photograph of an AI influencer character, 8k resolution, cinematic lighting, sharp detail";
  if (parts.length) prompt += `, ${parts.join(", ")}`;
  if (String(customPrompt || "").trim()) prompt += `, ${String(customPrompt).trim()}`;
  return prompt;
}
