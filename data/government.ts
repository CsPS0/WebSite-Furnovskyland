// Current office holders. Names are as people chose them; roles and duties are translation keys in messages/*.json (politics.roles / politics.duties).
import type { Dictionary } from "@/lib/i18n";

type Role = keyof Dictionary["politics"]["roles"];
type Duty = keyof Dictionary["politics"]["duties"];

// XIV. Federal Government: announced on 8 November 2026; acting and deputy prime minister as of 24 December 2026.
export const government: { role: Role; name: string; duty: Duty }[] = [
  { role: "acting_pm", name: "Acting PM Azurkapro (@azurkapro)", duty: "finance_education_justice" },
  { role: "pm_on_leave", name: "Prime Minister Levi (@deba15)", duty: "internal_work" },
  { role: "deputy_pm", name: "Deputy PM & Speaker Levi444 (@levi444x)", duty: "infrastructure_media" },
  { role: "minister", name: "Minister Hasi", duty: "defense_technology" },
  { role: "minister", name: "Minister Riccsuka (@riccsuka.)", duty: "foreign" },
  { role: "minister", name: "Minister Marcesz (@szigetihu)", duty: "statistics" },
  { role: "minister", name: "Minister Szabika", duty: "religion_culture" },
  { role: "minister", name: "Minister Lőrinczi Domokos (@lorinczidomokos3.0.)", duty: "communication" },
];

export const senate: { role: Role; name: string }[] = [
  { role: "senator", name: "Speaker Levi444 (@levi444x)" },
  {
    role: "deputy_senator",
    name: "Levi, Azurkapro, Levi444, Szabika, Riccsuka, Marcesz, Szórádi, Lőrinczi Domokos, Miss hatter",
  },
  {
    role: "observer_internal",
    name: "Dr. Attikasp, Happy Kiba, ZenithSX_, Xen Mikhail, Taiyo das Reichspiel, Felix Krovavsky",
  },
  {
    role: "observer_foreign",
    name: "H.R.H. Damian Ramirez-Casterwill, Szórádi, Levi444, ZenithSX_, Xen Mikhail",
  },
  {
    role: "observer_minecraft",
    name: "Égerliget: Azurkapro · Dzsungelfalva: Damian Ramirez-Casterwill · Olympic & Poseidon Islands: MeteorBarni · Értilos: Riccsuka",
  },
];
