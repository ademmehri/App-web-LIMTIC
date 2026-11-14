export interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  totalAdmins: number;
  totalModerators: number;
  totalRegularUsers: number;
  userGrowth: UserGrowth[];
  totalResearchers: number;
  activeResearchers: number;
  researchersByInstitution: ResearcherByInstitution[];
  totalPublications: number;
  publishedPublications: number;
  pendingPublications: number;
  rejectedPublications: number;
  publicationsByYear: PublicationByYear[];
  publicationsByDomain: PublicationByDomain[];
  totalDomains: number;
  domainStats: DomainStats[];
  totalNews: number;
  publishedNews: number;
  newsByType: NewsByType[];
  recentActivities: RecentActivity[];
  systemHealth: SystemHealth;
}

export interface UserGrowth {
  period: string;
  count: number;
  timestamp: string;
}

export interface ResearcherByInstitution {
  institution: string;
  count: number;
  percentage: number;
}

export interface PublicationByYear {
  year: number;
  count: number;
  published: number;
  pending: number;
  rejected: number;
}

export interface PublicationByDomain {
  domainName: string;
  count: number;
  percentage: number;
}

export interface DomainStats {
  domainName: string;
  description: string;
  researcherCount: number;
  publicationCount: number;
  percentage: number;
}

export interface NewsByType {
  type: string;
  count: number;
  percentage: number;
}

export interface RecentActivity {
  type: string;
  description: string;
  user: string;
  timestamp: string;
}

export interface SystemHealth {
  databaseConnected: boolean;
  totalStorageUsed: number;
  totalFilesUploaded: number;
  lastBackup: string;
  uptime: string;
}

export interface DashboardOverview {
  totalUsers: number;
  activeUsers: number;
  totalResearchers: number;
  totalPublications: number;
  publishedPublications: number;
  pendingPublications: number;
  totalDomains: number;
  totalNews: number;
  systemHealth: SystemHealth;
}