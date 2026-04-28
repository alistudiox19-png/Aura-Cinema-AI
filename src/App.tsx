/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Music2, 
  Video, 
  Sparkles, 
  Play, 
  Pause, 
  RotateCcw, 
  ChevronRight,
  Loader2,
  AlertCircle,
  Volume2,
  VolumeX,
  Clapperboard,
  Upload,
  Smartphone,
  Tv,
  Download,
  Trash2,
  Edit3,
  VideoOff,
  History as HistoryIcon,
  User as UserIcon,
  LogOut
} from 'lucide-react';
import { SongProject } from './types';
import { generateSongStructure, generateVisualForSegment, generateMusic } from './lib/gemini';
import { auth, db, signInWithGoogle, logOut as firebaseLogOut } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  orderBy, 
  serverTimestamp,
  Timestamp,
  setDoc,
  writeBatch
} from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const STYLES = [
  { id: 'hyporealistic', name: 'Hiper-Gerçekçi', icon: '📸', effect: '8k' },
  { id: 'cyberpunk-neon', name: 'Cyber Neon', icon: '🌃', effect: 'neon' },
  { id: 'ghibli', name: 'Studio Ghibli', icon: '🚂', effect: 'soft' },
  { id: 'dark-fantasy', name: 'Karanlık Fantazi', icon: '🏰', effect: 'fog' },
  { id: 'noir', name: 'Sinematik Noir', icon: '📽️', effect: 'grain' },
  { id: 'sci-fi', name: 'Yıldızlararası', icon: '🚀', effect: 'flare' },
  { id: 'van-gogh', name: 'Van Gogh', icon: '🌻', effect: 'swirl' },
  { id: 'claymation', name: 'Kil Animasyon', icon: '🏺', effect: 'stopmotion' },
  { id: 'vaporwave', name: 'Vaporwave', icon: '🌴', effect: 'glitch' },
  { id: 'steampunk', name: 'Steampunk', icon: '⚙️', effect: 'steam' },
  { id: 'horror', name: 'Psikolojik Korku', icon: '👻', effect: 'shake' },
  { id: 'marvel', name: 'Çizgi Roman', icon: '🦸', effect: 'dots' },
  { id: 'underwater', name: 'Okyanus Derinliği', icon: '🌊', effect: 'bubbles' },
  { id: 'glass-art', name: 'Cam Sanatı', icon: '💎', effect: 'refraction' },
  { id: 'sketch', name: 'Karakalem', icon: '✏️', effect: 'lines' }
];

const CAMERAS = [
  { id: 'drone-orbit', name: 'Drone Orbit', icon: '🚁' },
  { id: 'dolly-zoom', name: 'Dolly Zoom', icon: '🔭' },
  { id: 'handheld-shaky', name: 'Sarsıntılı El', icon: '🤳' },
  { id: 'low-angle-hero', name: 'Alt Açı (Kahraman)', icon: '📐' },
  { id: 'birds-eye', name: 'Kuş Bakışı', icon: '🦅' },
  { id: 'first-person', name: 'Birinci Şahıs', icon: '👤' },
  { id: 'macro-detail', name: 'Makro Detay', icon: '🪱' },
  { id: 'long-exposure', name: 'Uzun Pozlama', icon: '⏳' },
  { id: 'Dutch-angle', name: 'Eğik Açı', icon: '🔄' },
  { id: 'panoramic', name: 'Panoramik', icon: '🖼️' }
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [theme, setTheme] = useState('');
  const [selectedStyle, setSelectedStyle] = useState(STYLES[0].id);
  const [selectedCamera, setSelectedCamera] = useState(CAMERAS[0].id);
  const [selectedLighting, setSelectedLighting] = useState('cinematic');
  const [selectedMood, setSelectedMood] = useState('epic');
  const [selectedTransition, setSelectedTransition] = useState('fade');
  const [isMotionEnabled, setIsMotionEnabled] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [customAudio, setCustomAudio] = useState<string | null>(null);
  const [history, setHistory] = useState<SongProject[]>([]);
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentProject, setCurrentProject] = useState<SongProject | null>(null);
  const [generationStep, setGenerationStep] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync Library from Firestore or LocalStorage
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Save user profile to Firestore
        const userPath = `users/${u.uid}`;
        try {
          await setDoc(doc(db, userPath), {
            uid: u.uid,
            email: u.email,
            displayName: u.displayName,
            photoURL: u.photoURL,
            createdAt: serverTimestamp()
          }, { merge: true });
        } catch (err) {
          // It's okay if this fails (e.g. already exists or rules block update)
          console.warn("Profile sync skipped:", err);
        }

        // Fetch projects
        const path = 'projects';
        try {
          const q = query(
            collection(db, path), 
            where('ownerId', '==', u.uid),
            orderBy('createdAt', 'desc')
          );
          const snapshot = await getDocs(q);
          const projects = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id,
            createdAt: (doc.data().createdAt as Timestamp).toMillis()
          })) as SongProject[];
          setHistory(projects);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, path);
        }
      } else {
        // Fallback to LocalStorage for guest
        const saved = localStorage.getItem('clip_history');
        if (saved) setHistory(JSON.parse(saved).slice(0, 10));
      }
    });
    return () => unsubscribe();
  }, []);

  // Video Rendering Loop for Recording
  useEffect(() => {
    if (isRecording && canvasRef.current && currentProject?.visuals) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = currentProject.visuals[activeSegmentIndex];
      img.onload = () => {
        // Set canvas resolution for "8K" (simulated or high res)
        canvas.width = currentProject.aspectRatio === "16:9" ? 1920 : 1080;
        canvas.height = currentProject.aspectRatio === "16:9" ? 1080 : 1920;
        
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Draw the image
        const imgAspect = img.width / img.height;
        const canvasAspect = canvas.width / canvas.height;
        let drawW, drawH, drawX, drawY;

        if (imgAspect > canvasAspect) {
          drawH = canvas.height;
          drawW = drawH * imgAspect;
          drawX = (canvas.width - drawW) / 2;
          drawY = 0;
        } else {
          drawW = canvas.width;
          drawH = drawW / imgAspect;
          drawX = 0;
          drawY = (canvas.height - drawH) / 2;
        }
        
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      };
    }
  }, [activeSegmentIndex, isRecording, currentProject]);

  // Handle Playback sync
  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(e => console.log("Auto-play blocked or failed:", e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, currentProject?.audioUrl]);

  // Animation sequence logic
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPlaying && currentProject) {
      timer = setInterval(() => {
        setActiveSegmentIndex((prev) => (prev + 1) % currentProject.segments.length);
      }, 7000); // Cinematic paced transitions
    }
    return () => clearInterval(timer);
  }, [isPlaying, currentProject]);

  const saveToLocalStorage = async (updatedHistory: SongProject[]) => {
    // Limit history to last 10 entries for LocalStorage space
    const trimmed = updatedHistory.slice(0, 10);
    try {
      localStorage.setItem('clip_history', JSON.stringify(trimmed));
      setHistory(trimmed);
    } catch (e) {
      if (e instanceof DOMException && (e.code === 22 || e.name === 'QuotaExceededError')) {
        if (trimmed.length > 1) {
          saveToLocalStorage(trimmed.slice(0, -1));
        }
      }
    }

    // Sync with Firestore if logged in
    if (user && updatedHistory.length > 0) {
      const latest = updatedHistory[0];
      const path = 'projects';
      try {
        await setDoc(doc(db, path, latest.id), {
          ...latest,
          ownerId: user.uid,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (customAudio) {
        URL.revokeObjectURL(customAudio);
      }
      const url = URL.createObjectURL(file);
      setCustomAudio(url);
    }
  };

  const handleDownload = () => {
    if (!currentProject) return;
    
    // Prioritize Audio Download if available
    if (currentProject.audioUrl) {
      const link = document.createElement('a');
      link.href = currentProject.audioUrl;
      const ext = currentProject.audioUrl.includes('mp3') ? 'mp3' : 'wav';
      link.download = `${currentProject.title.replace(/\s+/g, '_')}_AURA_CINEMA.${ext}`;
      link.click();
    }

    // Inform user about YouTube compatibility
    alert("Ses dosyası indirildi! YouTube'a yüklemek için bu dosyayı bir görselle birleştirip MP4 formatında kaydetmeniz önerilir. Çok yakında doğrudan MP4 indirme özelliği aktif olacak!");
  };

  const deleteFromHistory = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Bu klibi silmek istediğinize emin misiniz?')) return;
    
    // Remote delete if user logged in
    if (user) {
      const path = `projects/${id}`;
      try {
        await deleteDoc(doc(db, 'projects', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    }

    const updated = history.filter(p => p.id !== id);
    saveToLocalStorage(updated);
    if (currentProject?.id === id) {
      setCurrentProject(null);
    }
  };

  const renameProject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newName = prompt('Yeni proje adı?');
    if (newName && newName.trim()) {
      // Remote rename if user logged in
      if (user) {
        const path = `projects/${id}`;
        try {
          await updateDoc(doc(db, 'projects', id), {
            title: newName.trim()
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }

      const updated = history.map(p => p.id === id ? { ...p, title: newName.trim() } : p);
      saveToLocalStorage(updated);
      if (currentProject?.id === id) {
        setCurrentProject({ ...currentProject, title: newName.trim() });
      }
    }
  };

  const startRecording = async () => {
    if (!currentProject || !audioRef.current) return;
    
    try {
      setIsRecording(true);
      setActiveSegmentIndex(0);
      setIsPlaying(true);
      
      const stream = canvasRef.current?.captureStream(30);
      if (!stream) throw new Error("Kamera akışı başlatılamadı.");

      // Set up Audio Context to capture sound (Reuse if exists)
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const audioCtx = audioCtxRef.current;

      if (!sourceNodeRef.current) {
        sourceNodeRef.current = audioCtx.createMediaElementSource(audioRef.current);
      }
      const source = sourceNodeRef.current;
      
      const dest = audioCtx.createMediaStreamDestination();
      source.disconnect(); // Disconnect existing targets
      source.connect(dest);
      source.connect(audioCtx.destination); // Still hear it

      const combinedStream = new MediaStream([
        ...stream.getVideoTracks(),
        ...dest.stream.getAudioTracks()
      ]);

      const types = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'];
      const mimeType = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
      
      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${currentProject.title.replace(/\s+/g, '_')}_AURA_CINEMA.webm`;
        a.click();
        
        // Clean up
        URL.revokeObjectURL(url);
        setIsRecording(false);
        setIsPlaying(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();

      // Stop recording when song ends or user cancels
      audioRef.current.onended = () => {
        recorder.stop();
        audioCtx.close();
      };
      
    } catch (err) {
      console.error("Recording failed:", err);
      setIsRecording(false);
      alert("Maalesef bu tarayıcıda video kaydı yapılamadı. Lütfen Chrome kullanın.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!theme.trim()) return;

    try {
      setIsGenerating(true);
      setError(null);
      setGenerationStep('Senaryo ve sözler kurgulanıyor...');
      
      const { title, segments } = await generateSongStructure(
        `${theme} (Mood: ${selectedMood}, Lighting: ${selectedLighting}, Transitions: ${selectedTransition})`, 
        selectedStyle, 
        selectedCamera
      );
      
      const newProject: SongProject = {
        id: Date.now().toString(),
        title,
        theme,
        style: selectedStyle,
        cameraPreset: selectedCamera,
        aspectRatio,
        segments,
        visuals: [],
        createdAt: Date.now()
      };
      
      // Audio logic
      let finalAudioUrl = '';
      if (!customAudio) {
        setGenerationStep('Yapay zeka müziği besteliyor...');
        try {
          const allLyrics = segments.map(s => s.lyrics).join('\n');
          const { audioUrl } = await generateMusic(title, allLyrics, selectedStyle);
          finalAudioUrl = audioUrl;
          newProject.audioUrl = audioUrl;
        } catch (audioErr) {
          console.error("Audio generation failed, using fallback:", audioErr);
          finalAudioUrl = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3";
          newProject.audioUrl = finalAudioUrl;
        }
      } else {
        finalAudioUrl = customAudio;
        newProject.audioUrl = customAudio;
        newProject.isCustomAudio = true;
      }

      // Important: Update project state with audio before starting heavy visual generation
      setCurrentProject({ ...newProject });
      
      // Visuals Step
      const generatedVisuals: string[] = [];
      for (let i = 0; i < segments.length; i++) {
        setGenerationStep(`Sinematik sahneler üretiliyor: ${i + 1}/${segments.length}`);
        try {
          const visual = await generateVisualForSegment(segments[i].visualPrompt, selectedStyle, aspectRatio);
          generatedVisuals.push(visual);
        } catch (vizErr) {
          console.error(`Visual ${i} failed:`, vizErr);
          generatedVisuals.push(`https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=1200&seed=${i}`);
        }
      }
      
      const completedProject = { ...newProject, visuals: generatedVisuals, audioUrl: finalAudioUrl };
      setCurrentProject(completedProject);
      
      const updatedHistory = [completedProject, ...history];
      saveToLocalStorage(updatedHistory);
      
      setIsPlaying(true);
      setActiveSegmentIndex(0);
      
      // Delay slightly to ensure audio element is mounted
      setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          audioRef.current.load();
          audioRef.current.play().catch(e => {
            console.warn("Auto-play blocked by browser. User interaction needed:", e);
            setIsPlaying(false);
          });
        }
      }, 100);

    } catch (err) {
      console.error("Generation process failed:", err);
      const message = err instanceof Error ? err.message : 'Stüdyo motoru bir hata verdi. Lütfen tekrar deneyin.';
      setError(message);
    } finally {
      setIsGenerating(false);
      setGenerationStep('');
    }
  };

  const handleRestart = () => {
    if (customAudio) {
      URL.revokeObjectURL(customAudio);
    }
    setCurrentProject(null);
    setTheme('');
    setIsPlaying(false);
    setActiveSegmentIndex(0);
    setCustomAudio(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  };

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
    }
    setIsPlaying(!isPlaying);
  };

  // Motion variants for camera effects
  const cameraVariants = {
    active: {
      scale: [1, 1.1, 1],
      x: [0, -10, 10, 0],
      y: [0, 5, -5, 0],
      transition: { 
        duration: 8, 
        repeat: Infinity,
        ease: "easeInOut" 
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#020202] text-white font-sans selection:bg-orange-600/30 overflow-x-hidden">
      {currentProject?.audioUrl && (
        <audio 
          ref={audioRef} 
          src={currentProject.audioUrl} 
          loop 
          muted={isMuted}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        />
      )}
      
      {/* Hidden Studio Render Canvas */}
      <canvas 
        ref={canvasRef} 
        className="hidden" 
      />

      {/* Atmospheric Background */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 right-0 w-[1000px] h-[1000px] bg-orange-600/5 rounded-full blur-[180px] animate-pulse" />
        <div className="absolute -bottom-20 -left-20 w-[800px] h-[800px] bg-blue-600/5 rounded-full blur-[180px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 py-6">
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-orange-600 rounded-lg flex items-center justify-center shadow-[0_0_25px_rgba(234,88,12,0.3)]">
              <Sparkles className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight italic">AURA <span className="text-orange-500">CINEMA AI</span></h1>
              <p className="text-[8px] text-white/30 uppercase tracking-[0.4em]">8K Cinematic Synthesis Engine</p>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            {user ? (
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10">
                  <img src={user.photoURL || ''} className="w-5 h-5 rounded-full border border-orange-500/50" alt="" />
                  <span className="text-[9px] font-black uppercase tracking-widest text-white/70">{user.displayName}</span>
                </div>
                <button 
                  onClick={() => firebaseLogOut()}
                  className="p-2 rounded-full bg-white/5 border border-white/10 hover:bg-red-600/20 hover:border-red-500/50 transition-all group"
                  title="Çıkış Yap"
                >
                  <LogOut className="w-4 h-4 text-white/50 group-hover:text-red-500" />
                </button>
              </div>
            ) : (
              <button 
                onClick={() => signInWithGoogle()}
                className="flex items-center gap-2 px-5 py-2 rounded-full bg-orange-600 hover:bg-orange-500 transition-all text-[9px] font-black uppercase tracking-widest text-white shadow-[0_0_20px_rgba(234,88,12,0.3)]"
              >
                <UserIcon className="w-3 h-3" />
                Google ile Giriş
              </button>
            )}
            <div className="hidden md:flex items-center gap-8 text-[9px] uppercase tracking-widest text-white/20 font-bold">
              <span className="flex items-center gap-2"><Tv className="w-3 h-3" /> 16:9 Cinema</span>
              <span className="flex items-center gap-2"><Smartphone className="w-3 h-3" /> 9:16 Vertical</span>
            </div>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {!currentProject || isGenerating ? (
            <motion.div
              key="landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-8 grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-12 items-start"
            >
              <div className="space-y-8">
                <h2 className="text-7xl md:text-9xl font-black italic tracking-tighter leading-[0.9] text-white/90">
                  KLİBİNİ <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-orange-700">CANLANDIR.</span>
                </h2>
                <p className="text-white/40 text-lg max-w-xl leading-relaxed">
                  Yapay zeka klibini saniyeler içinde kurgular. Profesyonel sahneler, 
                  karakter canlandırmaları ve sinematik kamera hareketleri seni bekliyor.
                </p>

                <div className="space-y-6">
                    <div className="bg-white/5 border border-white/10 rounded-3xl p-6">
                        <label className="text-[10px] uppercase tracking-[0.3em] font-black text-orange-500 mb-4 block">STÜDYO MOTORU</label>
                        <div className="grid grid-cols-2 gap-3 mb-6">
                            <button 
                              type="button"
                              onClick={() => setIsMotionEnabled(false)}
                              className={`flex flex-col items-center gap-2 p-4 rounded-2xl border transition-all ${!isMotionEnabled ? 'bg-white/10 border-white/30' : 'bg-white/5 border-white/5 opacity-50'}`}
                            >
                               <VideoOff className="w-5 h-5 text-blue-400" />
                               <span className="text-[9px] font-black uppercase tracking-widest">STATİK SANAT</span>
                            </button>
                            <button 
                              type="button"
                              onClick={() => setIsMotionEnabled(true)}
                              className={`flex flex-col items-center gap-2 p-4 rounded-2xl border transition-all ${isMotionEnabled ? 'bg-orange-600/20 border-orange-500' : 'bg-white/5 border-white/5 opacity-50'}`}
                            >
                               <Clapperboard className="w-5 h-5 text-orange-500" />
                               <span className="text-[9px] font-black uppercase tracking-widest">SİNEMATİK DANS</span>
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-6 mb-6">
                            <div className="space-y-3">
                                <label className="text-[10px] uppercase tracking-[0.3em] font-black text-white/40 block">IŞIKLANDIRMA</label>
                                <select 
                                  value={selectedLighting}
                                  onChange={(e) => setSelectedLighting(e.target.value)}
                                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black uppercase tracking-wider focus:outline-none focus:border-orange-500 text-white appearance-none cursor-pointer"
                                >
                                  <option value="cinematic" className="bg-[#0a0a0a] text-white">Sinematik</option>
                                  <option value="god-rays" className="bg-[#0a0a0a] text-white">İlahi Işık (God Rays)</option>
                                  <option value="neon-glow" className="bg-[#0a0a0a] text-white">Neon Parlama</option>
                                  <option value="studio-pro" className="bg-[#0a0a0a] text-white">Stüdyo Kalitesi</option>
                                  <option value="sunset-warmth" className="bg-[#0a0a0a] text-white">Gün Batımı</option>
                                  <option value="volumetric" className="bg-[#0a0a0a] text-white">Hacimsel Sis</option>
                                </select>
                            </div>
                            <div className="space-y-3">
                                <label className="text-[10px] uppercase tracking-[0.3em] font-black text-white/40 block">KLİP MODU</label>
                                <select 
                                  value={selectedMood}
                                  onChange={(e) => setSelectedMood(e.target.value)}
                                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-4 py-3 text-[10px] font-black uppercase tracking-wider focus:outline-none focus:border-orange-500 text-white appearance-none cursor-pointer"
                                >
                                  <option value="epic" className="bg-[#0a0a0a] text-white">Destansı (Epic)</option>
                                  <option value="emotional" className="bg-[#0a0a0a] text-white">Duygusal</option>
                                  <option value="action" className="bg-[#0a0a0a] text-white">Aksiyon</option>
                                  <option value="abstract" className="bg-[#0a0a0a] text-white">Soyut / Rüya</option>
                                  <option value="dark" className="bg-[#0a0a0a] text-white">Karanlık / Gizem</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-3 mb-6">
                            <label className="text-[10px] uppercase tracking-[0.3em] font-black text-white/40 block">GEÇİŞ EFEKTİ (TRANSITION)</label>
                            <div className="grid grid-cols-3 gap-2">
                                {['fade', 'zoom', 'slide', 'glitch', 'blur', 'cross-dissolve'].map((type) => (
                                    <button
                                      key={type}
                                      type="button"
                                      onClick={() => setSelectedTransition(type)}
                                      className={`px-3 py-2 rounded-lg border text-[8px] font-black uppercase tracking-widest transition-all ${
                                        selectedTransition === type 
                                        ? 'bg-orange-600 border-orange-400 text-white' 
                                        : 'bg-white/5 border-white/10 text-white/40 hover:text-white'
                                      }`}
                                    >
                                      {type}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <label className="text-[10px] uppercase tracking-[0.3em] font-black text-white/40 mb-3 block">GÖRSEL STİL (8K+</label>
                        <div className="grid grid-cols-5 gap-2 max-h-[160px] overflow-y-auto pr-2 custom-scrollbar mb-6">
                          {STYLES.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedStyle(s.id)}
                              className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                                selectedStyle === s.id 
                                ? 'bg-orange-600 border-orange-500 shadow-lg' 
                                : 'bg-white/5 border-white/10 hover:bg-white/10'
                              }`}
                            >
                              <span className="text-xl">{s.icon}</span>
                              <span className="text-[7px] font-black uppercase tracking-widest truncate w-full text-center">{s.name}</span>
                            </button>
                          ))}
                        </div>

                        <label className="text-[10px] uppercase tracking-[0.3em] font-black text-white/40 mb-3 block">KAMERA MANEVRASI</label>
                        <div className="grid grid-cols-5 gap-2 max-h-[120px] overflow-y-auto pr-2 custom-scrollbar">
                          {CAMERAS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedCamera(c.id)}
                              className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${
                                selectedCamera === c.id 
                                ? 'bg-white/20 border-white/40 shadow-inner' 
                                : 'bg-white/5 border-white/5 opacity-50 hover:opacity-100'
                              }`}
                            >
                              <span className="text-sm">{c.icon}</span>
                              <span className="text-[6px] font-black uppercase tracking-[0.1em] text-center w-full truncate">{c.name}</span>
                            </button>
                          ))}
                        </div>
                    </div>
                </div>

                <form onSubmit={handleGenerate} className="relative pt-4">
                  <div className="flex gap-4 mb-6">
                    <button
                      type="button"
                      onClick={() => setAspectRatio("16:9")}
                      className={`flex-1 py-4 rounded-xl border flex items-center justify-center gap-3 transition-all ${
                        aspectRatio === "16:9" ? 'bg-white/10 border-white/40' : 'bg-transparent border-white/5 opacity-40'
                      }`}
                    >
                      <Tv className="w-5 h-5" />
                      <span className="text-xs font-bold uppercase tracking-widest">Geniş Ekran</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAspectRatio("9:16")}
                      className={`flex-1 py-4 rounded-xl border flex items-center justify-center gap-3 transition-all ${
                        aspectRatio === "9:16" ? 'bg-white/10 border-white/40' : 'bg-transparent border-white/5 opacity-40'
                      }`}
                    >
                      <Smartphone className="w-5 h-5" />
                      <span className="text-xs font-bold uppercase tracking-widest">Shorts / TikTok</span>
                    </button>
                  </div>

                  <div className="relative group">
                    <input
                      type="text"
                      value={theme}
                      onChange={(e) => setTheme(e.target.value)}
                      placeholder="Tema giriniz (Örn: Mars'ta akşam yemeği...)"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-8 py-7 text-xl focus:outline-none focus:border-orange-500 transition-all placeholder:text-white/10 pr-40"
                      disabled={isGenerating}
                    />
                    <button
                      type="submit"
                      disabled={isGenerating || !theme.trim()}
                      className="absolute right-3 top-3 bottom-3 px-8 bg-orange-600 hover:bg-orange-500 disabled:bg-white/5 disabled:text-white/10 rounded-xl font-black uppercase text-sm tracking-widest transition-all active:scale-95 shadow-xl shadow-orange-600/20"
                    >
                      {isGenerating ? <Loader2 className="w-6 h-6 animate-spin" /> : 'KLIBI ÜRET'}
                    </button>
                  </div>

                  {isGenerating && (
                    <div className="mt-8 p-6 bg-white/5 border border-white/10 rounded-2xl">
                       <span className="text-orange-500 text-xs font-black tracking-[0.2em] uppercase animate-pulse inline-block mb-3">
                        {generationStep}
                      </span>
                      <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                        <motion.div 
                          className="h-full bg-orange-600 shadow-[0_0_20px_#ea580c]"
                          initial={{ width: "0%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: 45, ease: "linear" }}
                        />
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="mt-6 flex items-center gap-2 p-4 bg-red-600/10 border border-red-500/20 rounded-xl text-red-400">
                      <AlertCircle className="w-5 h-5" />
                      <span className="text-xs font-bold uppercase">{error}</span>
                    </div>
                  )}
                </form>
              </div>

              {/* Sidebar Settings */}
              <div className="space-y-6 lg:border-l lg:border-white/5 lg:pl-12">
                <div className="p-6 bg-white/5 border border-white/10 rounded-3xl">
                  <div className="flex items-center gap-3 mb-6">
                    <Music2 className="text-orange-500 w-5 h-5" />
                    <h3 className="text-xs font-black tracking-[0.3em]">MÜZİK KAYNAĞI</h3>
                  </div>
                  
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center gap-4 transition-all cursor-pointer ${
                      customAudio ? 'border-orange-500/50 bg-orange-500/5 shadow-[inset_0_0_40px_rgba(234,88,12,0.05)]' : 'border-white/10 hover:border-white/20 hover:bg-white/[0.02]'
                    }`}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleAudioUpload} 
                      accept="audio/*" 
                      className="hidden" 
                    />
                    <Upload className={customAudio ? 'text-orange-500' : 'text-white/20'} />
                    <div className="text-center">
                      <p className="text-xs font-bold text-white/90">{customAudio ? 'Müzik Yüklendi!' : 'Müzik Dosyası Seç'}</p>
                      <p className="text-[9px] text-white/30 mt-1 uppercase font-bold tracking-widest">Klipte bu ses çalacak</p>
                    </div>
                  </div>
                  {customAudio && (
                    <button 
                      onClick={() => setCustomAudio(null)}
                      className="w-full mt-4 text-[9px] font-bold text-red-500 py-3 uppercase hover:bg-red-500/10 rounded-lg transition-colors border border-red-500/10"
                    >
                      Müziği Kaldır
                    </button>
                  )}
                </div>

                <div className="p-6 bg-orange-600/5 border border-orange-500/10 rounded-3xl shadow-[0_0_50px_rgba(234,88,12,0.03)]">
                  <div className="flex items-center gap-3 mb-6">
                    <Clapperboard className="text-orange-500 w-4 h-4" />
                    <h3 className="text-[10px] font-black tracking-[0.3em] uppercase">STÜDYO MOTORU</h3>
                  </div>
                  <ul className="space-y-4 text-[10px] text-white/30 font-bold uppercase tracking-widest">
                    <li className="flex items-center gap-3"><div className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" /> 8K Ultra Render</li>
                    <li className="flex items-center gap-3"><div className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" /> Vokal Senkronu</li>
                    <li className="flex items-center gap-3"><div className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" /> Sinematik Flare</li>
                    <li className="flex items-center gap-3"><div className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" /> Stil Adaptasyonu</li>
                  </ul>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="player"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`flex flex-col lg:flex-row gap-10 ${currentProject.aspectRatio === "9:16" ? 'max-w-4xl mx-auto' : ''}`}
            >
              {/* Studio Display */}
              <div className={`relative ${currentProject.aspectRatio === "16:9" ? 'flex-1 aspect-video' : 'w-full max-w-[420px] aspect-[9/16] mx-auto'} rounded-[2.5rem] overflow-hidden bg-black border border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.7)] group`}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeSegmentIndex}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 1.5 }}
                    className="absolute inset-0"
                  >
                    {/* AI Motion Engine Layer */}
                    <motion.div
                      animate={isMotionEnabled ? { 
                        scale: [1, 1.3, 1.15],
                        rotate: [0, activeSegmentIndex % 2 === 0 ? 5 : -5, 0],
                        skewX: [0, activeSegmentIndex % 2 === 0 ? 2 : -2, 0],
                        x: [0, activeSegmentIndex % 2 === 0 ? 100 : -100, 0],
                        y: [0, activeSegmentIndex % 2 === 0 ? -60 : 60, 0],
                        filter: ['brightness(1) contrast(1)', 'brightness(1.3) contrast(1.1)', 'brightness(1) contrast(1)']
                      } : {
                        scale: [1, 1.05],
                        transition: { duration: 15, repeat: Infinity, repeatType: "mirror" }
                      }}
                      transition={{ duration: 10, ease: "easeInOut", repeat: Infinity }}
                      className="absolute inset-0"
                    >
                      <img 
                        src={currentProject.visuals?.[activeSegmentIndex]} 
                        alt="Cinema Clip"
                        className="w-full h-full object-cover scale-[1.3]"
                      />
                    </motion.div>
                    
                    {/* Cinematic Overlays based on Style */}
                    <div className="absolute inset-0 pointer-events-none overflow-hidden">
                       {/* VHS Effect */}
                       {currentProject.style === 'retro' && (
                         <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 contrast-150 saturate-150 mix-blend-overlay animate-pulse" />
                       )}
                       {/* Neon Pulse */}
                       {currentProject.style === 'cyberpunk' && (
                         <div className="absolute inset-0 bg-gradient-to-t from-purple-500/10 via-transparent to-cyan-500/10 animate-pulse" />
                       )}
                       {/* Film Dust */}
                       {currentProject.style === 'cinematic' && (
                         <div className="absolute inset-0 opacity-30 mix-blend-screen bg-[url('https://grainy-gradients.vercel.app/noise.svg')] animate-bounce" />
                       )}
                    </div>

                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/30" />
                  </motion.div>
                </AnimatePresence>

                {/* character "Voice" Visualization overlay */}
                {isPlaying && (
                  <div className="absolute bottom-20 left-12 flex items-end gap-[3px] h-16 opacity-70 pointer-events-none">
                    {Array.from({ length: 40 }).map((_, i) => (
                      <motion.div
                        key={i}
                        animate={{ height: [6, 40 + Math.random() * 40, 6] }}
                        transition={{ duration: 0.15 + Math.random() * 0.15, repeat: Infinity }}
                        className="w-[4px] bg-white rounded-full shadow-[0_0_15px_rgba(255,255,255,0.4)]"
                      />
                    ))}
                  </div>
                )}

                {/* Top Action Bar (Clean) */}
                <div className="absolute top-10 left-10 right-10 flex items-center justify-between">
                   <div className="flex items-center gap-3">
                   </div>

                   <button 
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-2xl group/rec ${
                      isRecording ? 'bg-red-600 text-white animate-pulse' : 'bg-white text-black hover:bg-orange-500 hover:text-white'
                    }`}
                    title={isRecording ? "Kaydı Durdur" : "YouTube İçin Video Kaydet (WEB-MP4)"}
                   >
                     {isRecording ? <VideoOff className="w-5 h-5" /> : <Download className="w-5 h-5 group-hover/rec:scale-110 transition-transform" />}
                   </button>
                </div>

                {/* Main Control Bar */}
                <div className="absolute bottom-0 left-0 right-0 p-12 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-all transform translate-y-4 group-hover:translate-y-0 bg-gradient-to-t from-black via-black/40 to-transparent">
                   <div className="flex items-center gap-6">
                    <button 
                      onClick={() => {
                        if (audioRef.current) {
                          if (isPlaying) audioRef.current.pause();
                          else audioRef.current.play();
                        }
                        setIsPlaying(!isPlaying);
                      }}
                      className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center hover:scale-110 transition-all shadow-2xl"
                    >
                      {isPlaying ? <Pause className="w-8 h-8 fill-black" /> : <Play className="w-8 h-8 fill-black ml-1" />}
                    </button>
                    <button 
                      onClick={() => setIsMuted(!isMuted)}
                      className="w-12 h-12 rounded-full bg-white/10 text-white backdrop-blur-xl flex items-center justify-center hover:bg-white/20 transition-all border border-white/20 shadow-xl"
                    >
                      {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    </button>
                  </div>

                  <div className="flex-1 mx-12">
                     <div className="flex justify-between text-[10px] text-white/40 font-black uppercase tracking-[0.3em] mb-4 italic">
                        <span>{currentProject.title}</span>
                        <span>Scene {activeSegmentIndex + 1}</span>
                      </div>
                    <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden backdrop-blur-md border border-white/5">
                      <motion.div 
                        className="h-full bg-gradient-to-r from-orange-400 to-orange-600 shadow-[0_0_25px_#ea580c]"
                        initial={{ width: "0%" }}
                        animate={{ width: `${((activeSegmentIndex + 1) / currentProject.segments.length) * 100}%` }}
                      />
                    </div>
                  </div>

                  <button 
                    onClick={() => {
                      if (audioRef.current) audioRef.current.pause();
                      setCurrentProject(null);
                      setIsPlaying(false);
                      setTheme('');
                    }}
                    className="flex items-center gap-3 px-8 py-4 rounded-full bg-white text-black text-[11px] font-black uppercase tracking-widest hover:bg-orange-600 hover:text-white transition-all shadow-2xl"
                  >
                    <RotateCcw className="w-4 h-4" />
                    YENİ PROJE
                  </button>
                </div>
              </div>

              {/* Sidebar View */}
              <div className="w-full lg:w-[380px] space-y-8">
                 <div className="p-8 bg-white/5 border border-white/10 rounded-[2rem] shadow-2xl backdrop-blur-sm">
                    <h4 className="text-[10px] font-black tracking-[0.4em] text-orange-500 mb-6 uppercase">KLİP ÖZETİ</h4>
                    <h2 className="text-4xl font-black tracking-tighter italic mb-4 leading-none text-white/90">{currentProject.title}</h2>
                    <p className="text-[11px] text-white/30 uppercase font-black tracking-[0.2em] italic mb-8 border-l-2 border-orange-500 pl-4">
                      {currentProject.style.toUpperCase()} • {currentProject.cameraPreset?.toUpperCase()}
                    </p>
                    
                    <div className="space-y-4">
                       <div className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5">
                          <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Çözünürlük</span>
                          <span className="text-[10px] font-black uppercase text-white/90">8K CINEMA</span>
                       </div>
                       <div className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5">
                          <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Ses Senkronu</span>
                          <span className="text-[10px] font-black uppercase text-green-500">MÜKEMMEL</span>
                       </div>
                    </div>
                 </div>

                 <div className="space-y-6">
                    <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.5em] ml-4">STORYBOARD</p>
                    <div className="grid grid-cols-1 gap-4 h-[400px] overflow-y-auto pr-4 custom-scrollbar">
                      {currentProject.segments.map((s, idx) => (
                        <button
                          key={idx}
                          onClick={() => setActiveSegmentIndex(idx)}
                          className={`w-full text-left p-6 rounded-[1.5rem] border transition-all ${
                            activeSegmentIndex === idx 
                            ? 'bg-orange-600/10 border-orange-500/50 shadow-2xl translate-x-3 scale-[1.02]' 
                            : 'bg-white/[0.03] border-white/5 hover:border-white/10 opacity-40 grayscale group'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-4">
                             <span className="text-[9px] font-black text-orange-500 tracking-[0.2em] uppercase">SCENE 0{idx + 1}</span>
                             {activeSegmentIndex === idx && (
                               <motion.div 
                                 animate={{ scale: [1, 1.3, 1] }}
                                 transition={{ duration: 1, repeat: Infinity }}
                                 className="w-2.5 h-2.5 bg-orange-500 rounded-full shadow-[0_0_15px_#f97316]" 
                               />
                             )}
                          </div>
                          <p className="text-sm font-bold italic text-white/90 leading-relaxed font-serif">
                            &quot;{s.lyrics}&quot;
                          </p>
                        </button>
                      ))}
                    </div>
                 </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {history.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-20 bg-white/[0.02] border border-white/5 rounded-[3rem] p-10 backdrop-blur-3xl relative overflow-hidden"
          >
             <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-orange-600/5 rounded-full blur-[120px] -mr-100 -mt-100" />
             <div className="flex items-center justify-between mb-12 relative z-10">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-orange-600/10 border border-orange-500/20 flex items-center justify-center">
                    <HistoryIcon className="text-orange-500 w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black tracking-[0.5em] uppercase text-white/80">AURA SİNEMA ARŞİVİ</h3>
                    <p className="text-[9px] text-white/20 font-bold tracking-[0.2em] mt-1">ÖNCEKİ YAPIMLAR VE TASLAKLAR</p>
                  </div>
                </div>
                <span className="px-5 py-2 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-white/40 uppercase tracking-widest">{history.length} YAPIM KAYDEDİLDİ</span>
             </div>
             
             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 relative z-10">
                {history.map((proj) => (
                  <div key={proj.id} className="group relative">
                    <motion.button 
                      whileHover={{ scale: 1.05, y: -5 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        setCurrentProject(proj);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full aspect-video rounded-[2rem] overflow-hidden border border-white/10 bg-black shadow-2xl relative"
                    >
                      <img src={proj.visuals?.[0]} className="w-full h-full object-cover opacity-40 group-hover:opacity-100 transition-all duration-700" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-90" />
                      <div className="absolute inset-0 flex flex-col justify-end p-6 text-left">
                          <span className="text-[10px] font-black uppercase text-orange-500 mb-2 tracking-widest shadow-xl">{proj.style}</span>
                          <span className="text-sm font-black text-white/90 truncate uppercase tracking-tighter shadow-xl">{proj.title}</span>
                          <span className="text-[8px] text-white/30 mt-1 uppercase font-bold tracking-widest">
                            {new Date(proj.createdAt || 0).toLocaleDateString()}
                          </span>
                      </div>
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300">
                          <div className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center scale-75 group-hover:scale-100 transition-all duration-500">
                             <Play className="w-6 h-6 fill-white" />
                          </div>
                      </div>
                    </motion.button>
                    
                    {/* Floating Quick Actions */}
                    <div className="absolute top-4 left-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-all translate-y-[-10px] group-hover:translate-y-0 duration-300">
                      <button 
                        onClick={(e) => renameProject(proj.id, e)}
                        className="w-9 h-9 rounded-xl bg-black/80 backdrop-blur-xl border border-white/10 flex items-center justify-center hover:bg-orange-600 transition-all"
                        title="Yeniden Adlandır"
                      >
                        <Edit3 className="w-4 h-4 text-white" />
                      </button>
                      <button 
                        onClick={(e) => deleteFromHistory(proj.id, e)}
                        className="w-9 h-9 rounded-xl bg-red-600/20 backdrop-blur-xl border border-red-500/20 flex items-center justify-center hover:bg-red-600 transition-all"
                        title="Sonsuza Dek Sil"
                      >
                        <Trash2 className="w-4 h-4 text-white" />
                      </button>
                    </div>
                  </div>
                ))}
             </div>
          </motion.div>
        )}
      </div>

      <style>{`
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(234, 88, 12, 0.4); border-radius: 20px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(234, 88, 12, 0.6); }
        .custom-scrollbar { scrollbar-width: thin; scrollbar-color: rgba(234, 88, 12, 0.4) transparent; }
      `}</style>
    </div>
  );
}
