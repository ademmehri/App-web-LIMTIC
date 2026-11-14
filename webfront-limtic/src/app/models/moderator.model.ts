import { Compte } from "./compte.model";
import { Domaine } from "./publication.model";

// ── ENUMS ────────────────────────────────────────────────────────────────────
export type NewsType = 'ACTUALITY' | 'ANNOUNCEMENT';

// ── MODELS (responses from backend) ──────────────────────────────────────────
export interface HomeContent {
  id: number;
  sectionKey: string;
  sectionTitle: string;
  content: string;
  displayOrder: number;
  active: boolean;
}

export interface News {
  id: number;
  title: string;
  content: string;
  type: NewsType;
  published: boolean;
  authorNom?: string;
  authorPrenom?: string;
  createdAt?: string;
}

export interface Project {
  id: number;
  title: string;
  description: string;
  startDate: string;   // LocalDate → string ISO
  endDate?: string;
  featured: boolean;
  imageUrl?: string;
  technologies?: string;
  projectUrl?: string;
}

// ── DTOs (request bodies) ─────────────────────────────────────────────────────
export interface HomeContentDto {
  sectionKey: string;
  sectionTitle: string;
  content: string;
  displayOrder: number;
  active: boolean;
}

export interface NewsDto {
  title: string;
  content: string;
  type: NewsType;
  published: boolean;
}

export interface ProjectDto {
  title: string;
  description: string;
  startDate: string;
  endDate?: string;
  featured: boolean;
  imageUrl?: string;
  technologies?: string;
  projectUrl?: string;
}
export interface Chercheur {
  id: number;
  telephone: string;
  institution: string;
  compte: Compte;
  domaines: Domaine[];
  dateCreation: string;
  dateDerniereModification: string;
}