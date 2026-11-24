import { Career } from '../models/career.model';
import { RequiredSkill } from '../models/required-skill.model';
import { SkillLevel } from '../models/skill.model';
import { SKILL_CATALOG } from './skill-catalog';

const r = (skillId: string, level: SkillLevel, weight: 1 | 2 | 3 = 2): RequiredSkill => ({
  skillId,
  level,
  weight,
  name: SKILL_CATALOG.find((c) => c.id === skillId)?.name ?? skillId,
});

// escoQuery = intitulé exact d'une occupation ESCO.
// Sans escoQuery, aucun appel ESCO n'est fait : la description locale est utilisée.
export const CAREER_CATALOG: Career[] = [
  {
    id: 'ai-engineer',
    title: 'AI Engineer',
    emoji: '🤖',
    domain: 'Artificial Intelligence',
    description: 'Designs, trains and deploys machine learning models inside real applications.',
    // pas d'équivalent ESCO
    requiredSkills: [
      r('python', 4, 3), r('tensorflow', 3, 3), r('pytorch', 3, 2), r('pandas', 3, 2),
      r('sql', 2), r('docker', 2), r('git', 2, 1), r('problem-solving', 3, 1),
    ],
  },
  {
    id: 'data-scientist',
    title: 'Data Scientist',
    emoji: '📊',
    domain: 'Data Science',
    description: 'Analyses large datasets to extract insights and build predictive models.',
    escoQuery: 'data scientist',
    requiredSkills: [
      r('python', 4, 3), r('pandas', 3, 3), r('sql', 3, 3), r('tensorflow', 2),
      r('communication', 3, 1), r('critical-thinking', 3, 1),
    ],
  },
  {
    id: 'frontend-developer',
    title: 'Frontend Developer',
    emoji: '🎨',
    domain: 'Web Development',
    description: 'Builds the user interfaces of web applications.',
    escoQuery: 'web developer', // à vérifier dans l'API
    requiredSkills: [
      r('javascript', 4, 3), r('typescript', 3, 2), r('angular', 3, 3), r('html', 4, 2),
      r('css', 3, 2), r('git', 2, 1), r('figma', 2, 1),
    ],
  },
  {
    id: 'backend-developer',
    title: 'Backend Developer',
    emoji: '⚙️',
    domain: 'Web Development',
    description: 'Builds APIs, business logic and data layers for applications.',
    escoQuery: 'software developer', // à vérifier dans l'API
    requiredSkills: [
      r('java', 3, 3), r('spring', 3, 3), r('sql', 3, 2), r('postgresql', 2, 2),
      r('docker', 2, 1), r('git', 3, 1),
    ],
  },
  {
    id: 'fullstack-developer',
    title: 'Full-Stack Developer',
    emoji: '🧱',
    domain: 'Web Development',
    description: 'Works on both the frontend and the backend of web products.',
    escoQuery: 'software developer', // à vérifier dans l'API
    requiredSkills: [
      r('javascript', 4, 3), r('typescript', 3, 2), r('angular', 3, 2), r('nodejs', 3, 3),
      r('mongodb', 2, 2), r('sql', 2, 2), r('git', 3, 1),
    ],
  },
  {
    id: 'cloud-engineer',
    title: 'Cloud Engineer',
    emoji: '☁️',
    domain: 'Cloud Computing',
    description: 'Designs and operates infrastructure on cloud platforms.',
    escoQuery: 'cloud architect', // occupation ESCO la plus proche
    requiredSkills: [
      r('aws', 3, 3), r('linux', 3, 3), r('terraform', 3, 2), r('docker', 3, 2),
      r('networking', 2, 2), r('python', 2, 1),
    ],
  },
  {
    id: 'devops-engineer',
    title: 'DevOps Engineer',
    emoji: '🔁',
    domain: 'DevOps',
    description: 'Automates build, test and deployment pipelines and keeps services reliable.',
    // pas d'équivalent ESCO trouvé
    requiredSkills: [
      r('docker', 4, 3), r('kubernetes', 3, 3), r('jenkins', 3, 2), r('linux', 3, 2),
      r('git', 3, 2), r('ansible', 2, 1), r('bash', 3, 1),
    ],
  },
  {
    id: 'cybersecurity-analyst',
    title: 'Cybersecurity Analyst',
    emoji: '🔐',
    domain: 'Cybersecurity',
    description: 'Monitors systems, investigates incidents and strengthens defences.',
    escoQuery: 'ICT security administrator',
    requiredSkills: [
      r('cybersecurity', 4, 3), r('networking', 3, 3), r('linux', 3, 2), r('python', 2, 1),
      r('critical-thinking', 3, 1),
    ],
  },
  {
    id: 'mobile-developer',
    title: 'Mobile Developer',
    emoji: '📱',
    domain: 'Mobile Development',
    description: 'Builds applications for Android and iOS.',
    escoQuery: 'mobile application developer',
    requiredSkills: [
      r('flutter', 3, 3), r('kotlin', 3, 2), r('git', 2, 1), r('figma', 2, 1), r('postman', 2, 1),
    ],
  },
  {
    id: 'project-manager',
    title: 'IT Project Manager',
    emoji: '🗂️',
    domain: 'Management',
    description: 'Plans, coordinates and delivers technology projects with a team.',
    escoQuery: 'ICT project manager',
    requiredSkills: [
      r('leadership', 3, 3), r('communication', 4, 3), r('teamwork', 4, 2),
      r('time-management', 3, 2), r('jira', 3, 2),
    ],
  },
];
