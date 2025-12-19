
export interface Criterion {
  id: string;
  name: string;
  description: string;
  maxScore: number;
}

export interface Rubric {
  id: string;
  title: string;
  taskDescription: string; // Instructions provided to the student
  criteria: Criterion[];
  updatedAt?: number; // For sorting saved rubrics
}

export interface CriterionResult {
  criterionId: string; // Mapping back is ideal, but AI might just return names. We'll ask for names.
  criterionName: string;
  score: number;
  reasoning: string;
  suggestions: string;
  detailedFeedback: string; // New field for comprehensive coaching
}

export interface AssessmentResult {
  studentName?: string;
  studentIndexNumber?: string;
  summary: string;
  totalScore: number;
  maxTotalScore: number;
  criteriaResults: CriterionResult[];
  strengths: string[];
  weaknesses: string[];
  aiGenerationProbability?: number; // 0-100
  aiGenerationReasoning?: string;
}

export enum AppStep {
  SETUP_RUBRIC = 'SETUP_RUBRIC',
  CALIBRATION = 'CALIBRATION',
  INPUT_ASSIGNMENT = 'INPUT_ASSIGNMENT',
  VIEW_REPORT = 'VIEW_REPORT',
  BATCH_REVIEW = 'BATCH_REVIEW',
}

export interface AssignmentFile {
  name: string;
  mimeType: string;
  data: string; // Base64 Data URL
}

export interface AssignmentData {
  text: string;
  url?: string; // New: Website URL support
  files: AssignmentFile[];
  submissionTitle?: string; // New: Track original filename or source title
  studentName?: string;
  studentIndexNumber?: string;
}

export interface BatchItem {
  id: string;
  fileName: string;
  fileData: AssignmentData; // The raw input
  status: 'pending' | 'processing' | 'review_needed' | 'approved' | 'error';
  result?: AssessmentResult;
  errorMessage?: string;
}

export interface CalibrationExample {
  id: string;
  assignmentData: AssignmentData;
  scoreGiven: number;
  markerNotes: string; // The human marker's feedback or reasoning
}
