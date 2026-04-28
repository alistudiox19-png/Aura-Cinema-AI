export interface SongSegment {
  lyrics: string;
  visualPrompt: string;
}

export interface SongProject {
  id: string;
  title: string;
  theme: string;
  style: string;
  cameraPreset?: string;
  aspectRatio: "16:9" | "9:16";
  segments: SongSegment[];
  visuals?: string[]; // base64 images
  audioUrl?: string;
  isCustomAudio?: boolean;
  createdAt: number;
  ownerId?: string;
}
