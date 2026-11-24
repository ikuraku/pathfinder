import { RequiredSkill } from "./required-skill.model";
export interface Career {
   id: string;
  title: string;
  emoji: string;
  domain: string; // doit être une clé de INTEREST_KEYWORDS (ex. 'Cloud Computing')
  description: string; // description locale (repli si ESCO ne répond pas)
  escoQuery?: string; // terme de recherche ESCO
  requiredSkills: RequiredSkill[];

}
