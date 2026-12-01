"use client";

import { useState, useEffect, useRef } from "react";
import { createClient, User } from "@supabase/supabase-js";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import {
  Upload,
  Send,
  BookOpen,
  Users,
  Sparkles,
  CheckSquare,
  FileText,
  AlertCircle,
  LogOut,
  GraduationCap,
  Circle,
  MessageSquare,
  X,
  Plus,
  FolderOpen,
  Layers,
  CheckCircle2,
  XCircle,
  Trophy,
  RotateCcw,
  Lightbulb,
  SlidersHorizontal,
  BrainCircuit,
  Swords,
  Play,
  Medal,
  UserCheck,
  Sigma,
  FileSpreadsheet,
  Download,
  Copy,
  Check,
  Code2,
} from "lucide-react";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface StudentProfile {
  id: string;
  email: string;
  full_name: string;
  department: string;
  semester: string;
  active_course: string;
  last_seen: string;
}

interface StudentFileRecord {
  user_id: string;
  course_name: string;
  file_name: string;
  file_hash: string;
}

interface MatchedPeer extends StudentProfile {
  matchScore: number;
  matchReason: string;
  sharedFileName?: string;
}

interface ChatMessage {
  id?: number;
  course_name: string;
  sender_name: string;
  message: string;
  created_at?: string;
}

interface CourseMaterial {
  courseName: string;
  files: string[];
  chunkCount: number;
}

interface QuizQuestion {
  topic?: string;
  difficulty?: string;
  question: string;
  options: string[];
  correctIndex: number;
  hint?: string;
  explanation: string;
}

interface BattlePayload {
  battleId: string;
  creator: string;
  difficulty: string;
  questions: QuizQuestion[];
}

interface BattleScorePayload {
  battleId: string;
  player: string;
  score: number;
  total: number;
  percentage: number;
}

const BATTLE_PREFIX = "__QUIZ_BATTLE__:";
const SCORE_PREFIX = "__QUIZ_SCORE__:";

const DEFAULT_COURSES = [
  "Αντικειμενοστρεφής Προγραμματισμός",
  "Βάσεις Δεδομένων",
  "Δίκτυα Υπολογιστών",
  "Τεχνητή Νοημοσύνη",
];

async function computeFileHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function extractKeywords(filename: string): string[] {
  return filename
    .toLowerCase()
    .replace(/\.pdf$/i, "")
    .split(/[\s_\-.,()0-9]+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        !["notes", "lecture", "pdf", "simeioseis", "dialexi", "ergasia"].includes(w)
    );
}

export default function StudyBuddyApp() {
  // Auth & Profile State
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Auth Form State
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("Πληροφορική");
  const [semester, setSemester] = useState("3ο Εξάμηνο");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Courses & Materials Library State
  const [courseName, setCourseName] = useState(DEFAULT_COURSES[0]);
  const [coursesMap, setCoursesMap] = useState<Record<string, CourseMaterial>>({});
  const [newCourseInput, setNewCourseInput] = useState("");
  const [showNewCourseBox, setShowNewCourseBox] = useState(false);

  // Multi-PDF Upload State
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [uploadStatus, setUploadStatus] = useState<{ type: "ok" | "err" | ""; text: string }>({
    type: "",
    text: "",
  });

  // AI Agent & Copy/Export State
  const [aiMessages, setAiMessages] = useState<
    { role: "user" | "ai"; text: string; title?: string }[]
  >([]);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedCodeBlock, setCopiedCodeBlock] = useState<string | null>(null);

  // Enriched Interactive Quiz & Battle State
  const [showQuizSetup, setShowQuizSetup] = useState(false);
  const [quizDifficulty, setQuizDifficulty] = useState<"Βασικό" | "Εξεταστικής" | "Προχωρημένο">(
    "Εξεταστικής"
  );
  const [quizCount, setQuizCount] = useState<number>(5);
  const [quizTopicFocus, setQuizTopicFocus] = useState("");
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [activeBattleId, setActiveBattleId] = useState<string | null>(null);
  const [battleShared, setBattleShared] = useState(false);

  // Floating Pop-up Study Room & Smart Squad Matching State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [onlinePeers, setOnlinePeers] = useState<MatchedPeer[]>([]);
  const [onlySimilarPeers, setOnlySimilarPeers] = useState(false);
  const [peerMessages, setPeerMessages] = useState<ChatMessage[]>([]);
  const [peerInput, setPeerInput] = useState("");
  const [chatError, setChatError] = useState("");

  const aiEndRef = useRef<HTMLDivElement>(null);
  const peerEndRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef<number>(0);
  const isChatOpenRef = useRef<boolean>(isChatOpen);
  const messageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) setUnreadCount(0);
  }, [isChatOpen]);

  // Εξαγωγή απάντησης σε καθαρό ακαδημαϊκό PDF (με KaTeX μαθηματικά & code blocks)
  const exportMessageToPdf = (idx: number, docTitle?: string) => {
    const el = messageRefs.current[idx];
    if (!el) return;

    const printWindow = window.open("", "_blank", "width=920,height=740");
    if (!printWindow) return;

    const cleanTitle = docTitle || `Σημειώσεις — ${courseName}`;
    const katexCss = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((node) => node.outerHTML)
      .join("\n");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="el">
      <head>
        <meta charset="UTF-8" />
        <title>${cleanTitle}</title>
        ${katexCss}
        <style>
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            color: #0f172a;
            background: #ffffff;
            padding: 40px;
            line-height: 1.65;
            max-width: 840px;
            margin: 0 auto;
          }
          .doc-header {
            border-bottom: 2px solid #4f46e5;
            padding-bottom: 12px;
            margin-bottom: 24px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
          }
          .doc-header h1 {
            font-size: 20px;
            margin: 0;
            color: #1e1b4b;
          }
          .doc-meta {
            font-size: 11px;
            color: #64748b;
          }
          h1, h2, h3 { color: #1e293b !important; margin-top: 18px; }
          p, li, td, th, span, div { color: #0f172a !important; }
          strong { color: #312e81 !important; font-weight: 700; }
          table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1 !important; padding: 8px; text-align: left; }
          th { background-color: #f1f5f9 !important; }
          pre {
            background-color: #f8fafc !important;
            color: #0f172a !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 6px;
            padding: 12px !important;
            white-space: pre-wrap !important;
            font-family: 'Consolas', 'Courier New', monospace !important;
            font-size: 12px !important;
          }
          code {
            background-color: #f1f5f9 !important;
            color: #0f172a !important;
            font-family: 'Consolas', 'Courier New', monospace !important;
          }
          button { display: none !important; }
          blockquote {
            border-left: 4px solid #4f46e5 !important;
            background: #f8fafc !important;
            padding: 8px 14px;
            margin: 12px 0;
          }
          @media print {
            body { padding: 18px; }
          }
        </style>
      </head>
      <body>
        <div class="doc-header">
          <div>
            <h1>${cleanTitle}</h1>
            <div class="doc-meta">Μάθημα: ${courseName} • Φοιτητής: ${
      profile?.full_name || user?.email || ""
    }</div>
          </div>
          <div class="doc-meta">StudyBuddy AI • ${new Date().toLocaleDateString("el-GR")}</div>
        </div>
        <div>${el.innerHTML}</div>
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 350);
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const copyMarkdownText = (idx: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  // 1. Έλεγχος ενεργής συνεδρίας
  useEffect(() => {
    const initAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user) {
        setUser(session.user);
        await loadProfile(session.user);
      }
      setAuthLoading(false);
    };

    initAuth();

    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        await loadProfile(currentUser);
      } else {
        setProfile(null);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const loadProfile = async (currentUser: User) => {
    const { data } = await supabase
      .from("student_profiles")
      .select("*")
      .eq("id", currentUser.id)
      .single();

    if (data) {
      setProfile(data);
      if (data.active_course) setCourseName(data.active_course);
    } else {
      const fallbackProfile: StudentProfile = {
        id: currentUser.id,
        email: currentUser.email || "",
        full_name:
          currentUser.user_metadata?.full_name || currentUser.email?.split("@")[0] || "Φοιτητής",
        department: currentUser.user_metadata?.department || "Πληροφορική",
        semester: currentUser.user_metadata?.semester || "3ο Εξάμηνο",
        active_course: courseName,
        last_seen: new Date().toISOString(),
      };
      await supabase.from("student_profiles").upsert(fallbackProfile);
      setProfile(fallbackProfile);
    }
  };

  // 2. Φόρτωση Μαθημάτων & PDFs
  const fetchCourseLibrary = async () => {
    const { data, error } = await supabase.from("documents").select("metadata").limit(1000);

    const map: Record<string, CourseMaterial> = {};
    DEFAULT_COURSES.forEach((c) => {
      map[c] = { courseName: c, files: [], chunkCount: 0 };
    });

    if (!error && data) {
      data.forEach((row: { metadata?: Record<string, string> }) => {
        const meta = row.metadata || {};
        const cName = meta.course_name || "Γενικό Υλικό";
        const fName =
          meta.file_name || meta.source || meta.filename || `Σημειώσεις (${cName}).pdf`;

        if (!map[cName]) {
          map[cName] = { courseName: cName, files: [], chunkCount: 0 };
        }
        map[cName].chunkCount += 1;
        if (fName && !map[cName].files.includes(fName)) {
          map[cName].files.push(fName);
        }
      });
    }

    setCoursesMap((prev) => {
      const merged = { ...map };
      Object.keys(prev).forEach((k) => {
        if (!merged[k]) merged[k] = prev[k];
      });
      return merged;
    });
  };

  useEffect(() => {
    if (user) {
      fetchCourseLibrary();
    }
  }, [user]);

  const handleAddCourse = () => {
    const trimmed = newCourseInput.trim();
    if (!trimmed) return;
    setCoursesMap((prev) => ({
      ...prev,
      [trimmed]: prev[trimmed] || { courseName: trimmed, files: [], chunkCount: 0 },
    }));
    setCourseName(trimmed);
    setNewCourseInput("");
    setShowNewCourseBox(false);
    setAiMessages([]);
    setQuizQuestions([]);
    setActiveBattleId(null);
    setBattleShared(false);
    setShowQuizSetup(false);
    setUnreadCount(0);
    prevMsgCountRef.current = 0;
  };

  const handleSelectCourse = (selected: string) => {
    if (selected === courseName) return;
    setCourseName(selected);
    setAiMessages([]);
    setQuizQuestions([]);
    setActiveBattleId(null);
    setBattleShared(false);
    setShowQuizSetup(false);
    setSelectedAnswers({});
    setRevealedHints({});
    setQuizSubmitted(false);
    setUnreadCount(0);
    prevMsgCountRef.current = 0;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);

    if (isSignUp) {
      if (!fullName.trim()) {
        setAuthError("Συμπλήρωσε το ονοματεπώνυμό σου.");
        setAuthSubmitting(false);
        return;
      }
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            department: department.trim(),
            semester: semester.trim(),
          },
        },
      });
      if (error) setAuthError(error.message);
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError("Λάθος email ή κωδικός πρόσβασης.");
    }
    setAuthSubmitting(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setAiMessages([]);
    setQuizQuestions([]);
    setPeerMessages([]);
  };

  useEffect(() => {
    aiEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiMessages, aiLoading, quizQuestions]);

  useEffect(() => {
    if (isChatOpen) {
      peerEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [peerMessages.length, isChatOpen]);

  // 3. Smart Peer & Squad Matching
  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    const syncSmartMatching = async () => {
      await supabase
        .from("student_profiles")
        .update({
          active_course: courseName,
          last_seen: new Date().toISOString(),
        })
        .eq("id", user.id);

      const activeThreshold = new Date(Date.now() - 45 * 1000).toISOString();
      const { data: peersData } = await supabase
        .from("student_profiles")
        .select("*")
        .eq("active_course", courseName)
        .gte("last_seen", activeThreshold);

      if (!isMounted || !peersData) return;

      const { data: filesData } = await supabase
        .from("student_files")
        .select("user_id, course_name, file_name, file_hash")
        .eq("course_name", courseName);

      const allFiles: StudentFileRecord[] = filesData || [];
      const myFiles = allFiles.filter((f) => f.user_id === user.id);
      const myHashes = new Set(myFiles.map((f) => f.file_hash));
      const myKeywords = new Set(myFiles.flatMap((f) => extractKeywords(f.file_name)));

      const enrichedPeers: MatchedPeer[] = peersData.map((peer: StudentProfile) => {
        if (peer.id === user.id) {
          return {
            ...peer,
            matchScore: 100,
            matchReason: "Εσύ",
          };
        }

        const peerFiles = allFiles.filter((f) => f.user_id === peer.id);
        const exactFileMatch = peerFiles.find((f) => myHashes.has(f.file_hash));

        if (exactFileMatch) {
          return {
            ...peer,
            matchScore: 98,
            matchReason: "Ίδιο PDF",
            sharedFileName: exactFileMatch.file_name,
          };
        }

        const similarFileMatch = peerFiles.find((f) =>
          extractKeywords(f.file_name).some((kw) => myKeywords.has(kw))
        );

        if (similarFileMatch) {
          return {
            ...peer,
            matchScore: 82,
            matchReason: "Παρόμοιο αρχείο",
            sharedFileName: similarFileMatch.file_name,
          };
        }

        if (profile && peer.semester === profile.semester) {
          return {
            ...peer,
            matchScore: 65,
            matchReason: "Ίδιο μάθημα & εξάμηνο",
          };
        }

        return {
          ...peer,
          matchScore: 50,
          matchReason: "Ίδιο μάθημα",
        };
      });

      enrichedPeers.sort((a, b) => b.matchScore - a.matchScore);
      setOnlinePeers(enrichedPeers);
    };

    syncSmartMatching();
    const presenceInterval = setInterval(syncSmartMatching, 10000);

    return () => {
      isMounted = false;
      clearInterval(presenceInterval);
    };
  }, [user, courseName, profile]);

  // 4. Συγχρονισμός Study Room & Quiz Battle Messages
  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    setChatError("");

    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from("study_messages")
        .select("*")
        .eq("course_name", courseName)
        .order("created_at", { ascending: true });

      if (!isMounted) return;

      if (error) {
        setChatError("Σφάλμα φόρτωσης chat: " + error.message);
      } else if (data) {
        setPeerMessages(data);
        if (
          !isChatOpenRef.current &&
          prevMsgCountRef.current > 0 &&
          data.length > prevMsgCountRef.current
        ) {
          setUnreadCount((prev) => prev + (data.length - prevMsgCountRef.current));
        }
        prevMsgCountRef.current = data.length;
      }
    };

    fetchMessages();
    const interval = setInterval(fetchMessages, 2000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [user, courseName]);

  // Έξυπνο Μαζικό Ανέβασμα Πολλαπλών PDF (Auto-Detect + File Hash)
  const handlePdfUpload = async () => {
    if (files.length === 0 || !user) return;
    setUploading(true);
    setUploadStatus({ type: "", text: "" });

    let successCount = 0;
    let lastDetectedCourse = courseName;
    const failedFiles: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const currentFile = files[i];
      setUploadProgress({ current: i + 1, total: files.length });
      setUploadStatus({
        type: "ok",
        text: `Ανάλυση (${i + 1}/${files.length}): «${currentFile.name}»...`,
      });

      let fileHash = "";
      try {
        fileHash = await computeFileHash(currentFile);
      } catch {
        fileHash = `${currentFile.name}_${currentFile.size}`;
      }

      const formData = new FormData();
      formData.append("data", currentFile);
      formData.append("file_name", currentFile.name);

      try {
        const res = await fetch(process.env.NEXT_PUBLIC_N8N_UPLOAD_URL!, {
          method: "POST",
          body: formData,
        });

        if (res.ok) {
          let detectedCourse = courseName;
          try {
            const data = await res.json();
            if (data?.course_name && typeof data.course_name === "string") {
              detectedCourse = data.course_name.trim();
            }
          } catch {
            // Fallback
          }

          await supabase.from("student_files").upsert(
            {
              user_id: user.id,
              course_name: detectedCourse,
              file_name: currentFile.name,
              file_hash: fileHash,
            },
            { onConflict: "user_id,course_name,file_hash" }
          );

          setCoursesMap((prev) => {
            const existing = prev[detectedCourse] || {
              courseName: detectedCourse,
              files: [],
              chunkCount: 0,
            };
            const updatedFiles = existing.files.includes(currentFile.name)
              ? existing.files
              : [...existing.files, currentFile.name];
            return {
              ...prev,
              [detectedCourse]: {
                ...existing,
                files: updatedFiles,
                chunkCount: existing.chunkCount + 1,
              },
            };
          });

          lastDetectedCourse = detectedCourse;
          successCount += 1;
        } else {
          failedFiles.push(currentFile.name);
        }
      } catch {
        failedFiles.push(currentFile.name);
      }
    }

    setUploadProgress(null);
    setUploading(false);

    if (successCount > 0) {
      setCourseName(lastDetectedCourse);
      setAiMessages([]);
      setQuizQuestions([]);
      setActiveBattleId(null);
      setBattleShared(false);
      setFiles([]);
      setTimeout(fetchCourseLibrary, 2500);
    }

    if (failedFiles.length === 0) {
      setUploadStatus({
        type: "ok",
        text: `Ολοκληρώθηκε! Ανέβηκαν επιτυχώς ${successCount} PDF αρχεία (τελευταίο μάθημα: «${lastDetectedCourse}»).`,
      });
    } else if (successCount > 0) {
      setUploadStatus({
        type: "err",
        text: `Ανέβηκαν ${successCount}/${files.length} αρχεία. Απέτυχαν: ${failedFiles.join(", ")}`,
      });
    } else {
      setUploadStatus({
        type: "err",
        text: "Αποτυχία σύνδεσης κατά το ανέβασμα. Έλεγξε ότι τρέχει το n8n.",
      });
    }
  };

  // Ερώτηση στον AI Agent
  const sendAiMessage = async (customPrompt?: string, docTitle?: string) => {
    const query = customPrompt || aiInput;
    if (!query.trim() || aiLoading) return;

    setQuizQuestions([]);
    setActiveBattleId(null);
    setBattleShared(false);
    setShowQuizSetup(false);
    setAiMessages((prev) => [...prev, { role: "user", text: docTitle || query }]);
    if (!customPrompt) setAiInput("");

    const courseData = coursesMap[courseName];
    if (!courseData || courseData.chunkCount === 0) {
      setAiMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: `Δεν υπάρχει ακόμα ανεβασμένο υλικό (PDF) για το μάθημα **«${courseName}»**. Ανέβασε πρώτα ένα PDF από το μενού αριστερά.`,
        },
      ]);
      return;
    }

    setAiLoading(true);

    try {
      const res = await fetch(process.env.NEXT_PUBLIC_N8N_AGENT_URL!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          course_name: courseName,
          user_id: user?.id || "default_student",
        }),
      });
      const data = await res.json();
      setAiMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: data.reply || "Δεν ελήφθη απάντηση από τον Agent.",
          title: docTitle || `Σημειώσεις — ${courseName}`,
        },
      ]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        { role: "ai", text: "Σφάλμα επικοινωνίας με τον AI Agent." },
      ]);
    }
    setAiLoading(false);
  };

  // Δημιουργία Διαδραστικού Quiz
  const generateInteractiveQuiz = async () => {
    if (quizLoading || aiLoading) return;

    const courseData = coursesMap[courseName];
    if (!courseData || courseData.chunkCount === 0) {
      setShowQuizSetup(false);
      setAiMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: `Δεν υπάρχει ακόμα ανεβασμένο υλικό (PDF) για το μάθημα **«${courseName}»** ώστε να δημιουργηθεί Quiz.`,
        },
      ]);
      return;
    }

    setShowQuizSetup(false);
    setQuizLoading(true);
    setQuizQuestions([]);
    setSelectedAnswers({});
    setRevealedHints({});
    setQuizSubmitted(false);
    setActiveBattleId(null);
    setBattleShared(false);

    const focusInstruction = quizTopicFocus.trim()
      ? `Εστίασε ΚΥΡΙΩΣ στη θεματική ενότητα: "${quizTopicFocus.trim()}".`
      : `Κάλυψε διαφορετικές, σημαντικές θεματικές ενότητες από το εσωτερικό των σημειώσεων (όχι μόνο την αρχή).`;

    const difficultyGuide =
      quizDifficulty === "Βασικό"
        ? "Επίπεδο Βασικό: Έλεγχος κατανόησης θεμελιωδών ορισμών, εννοιών και βασικών αρχών."
        : quizDifficulty === "Προχωρημένο"
        ? "Επίπεδο Προχωρημένο: Συνδυαστικές ερωτήσεις κρίσης, ανάλυση οριακών περιπτώσεων, πολυπλοκότητας ή μαθηματικών αποδείξεων με ρεαλιστικές παραπλανητικές επιλογές."
        : "Επίπεδο Εξεταστικής: Ερωτήσεις εφαρμογής της θεωρίας στην πράξη, σύγκρισης μεθόδων, επίλυσης προβλημάτων και ερμηνείας αποτελεσμάτων.";

    const quizPrompt = `Είσαι καθηγητής πανεπιστημίου. Δημιούργησε ένα ουσιαστικό, υψηλού επιπέδου τεστ αυτοαξιολόγησης ${quizCount} ερωτήσεων πολλαπλής επιλογής ΑΠΟΚΛΕΙΣΤΙΚΑ πάνω στην επιστημονική ύλη του μαθήματος "${courseName}".
${focusInstruction}
${difficultyGuide}

ΑΥΣΤΗΡΟΙ ΚΑΝΟΝΕΣ:
1. ΑΠΑΓΟΡΕΥΟΝΤΑΙ ΑΥΣΤΗΡΑ ερωτήσεις για οργανωτικά, διοικητικά ή τυπικά στοιχεία του PDF (όπως ημερομηνίες παράδοσης εργασιών, εξάμηνα, ονόματα καθηγητών, αίθουσες, βαθμολόγηση μαθήματος, κωδικούς, βιβλιογραφία, πίνακα περιεχομένων ή αριθμούς σελίδων).
2. Κάθε ερώτηση πρέπει να εξετάζει ουσιαστική γνώση: μηχανισμούς λειτουργίας, αλγορίθμους, μαθηματικούς τύπους, φυσικούς νόμους, πλεονεκτήματα/μειονεκτήματα μεθόδων ή πρακτικά σενάρια εφαρμογής.
3. Οι 4 επιλογές πρέπει να είναι επιστημονικά εύλογες και ισοδύναμου μήκους.
4. Χρησιμοποίησε LaTeX ($...$) όπου υπάρχουν μαθηματικές εκφράσεις, μεταβλητές ή τύποι.

Επίστρεψε ΜΟΝΟ ένα έγκυρο JSON array (χωρίς εισαγωγικό κείμενο ή σχόλια) με ακριβώς ${quizCount} αντικείμενα αυτής της δομής:
[
  {
    "topic": "Σύντομος τίτλος ενότητας (2-4 λέξεις)",
    "difficulty": "${quizDifficulty}",
    "question": "Η αναλυτική εκφώνηση της ερώτησης",
    "options": ["Επιλογή Α", "Επιλογή Β", "Επιλογή Γ", "Επιλογή Δ"],
    "correctIndex": 0,
    "hint": "Μια έξυπνη υπόδειξη χωρίς να αποκαλύπτει την απάντηση.",
    "explanation": "Αναλυτική επιστημονική επεξήγηση γιατί η σωστή απάντηση ισχύει."
  }
]`;

    try {
      const res = await fetch(process.env.NEXT_PUBLIC_N8N_AGENT_URL!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: quizPrompt,
          course_name: courseName,
          user_id: `${user?.id || "student"}_quiz_${Date.now()}`,
        }),
      });
      const data = await res.json();
      const rawReply: string = data.reply || "";

      const jsonMatch = rawReply.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed: QuizQuestion[] = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQuizQuestions(parsed);
        } else {
          throw new Error("Empty quiz array");
        }
      } else {
        setAiMessages((prev) => [...prev, { role: "ai", text: rawReply }]);
      }
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: "Δεν κατέστη δυνατή η δημιουργία διαδραστικού Quiz αυτή τη στιγμή. Δοκίμασε ξανά.",
        },
      ]);
    }

    setQuizLoading(false);
  };

  // Δημοσίευση Quiz Battle στο Live Study Room
  const shareQuizBattleToRoom = async () => {
    if (!user || quizQuestions.length === 0 || battleShared) return;

    const newBattleId = activeBattleId || `battle_${Date.now()}`;
    const creatorName = profile?.full_name || user.email?.split("@")[0] || "Φοιτητής";

    const payload: BattlePayload = {
      battleId: newBattleId,
      creator: creatorName,
      difficulty: quizDifficulty,
      questions: quizQuestions,
    };

    const senderDisplay = profile
      ? `${profile.full_name} (${profile.semester})`
      : creatorName;

    const { data, error } = await supabase
      .from("study_messages")
      .insert([
        {
          course_name: courseName,
          sender_name: senderDisplay,
          message: `${BATTLE_PREFIX}${JSON.stringify(payload)}`,
        },
      ])
      .select()
      .single();

    if (!error && data) {
      setActiveBattleId(newBattleId);
      setBattleShared(true);
      setIsChatOpen(true);
      setPeerMessages((prev) => {
        if (prev.some((m) => m.id === data.id)) return prev;
        const next = [...prev, data];
        prevMsgCountRef.current = next.length;
        return next;
      });
    }
  };

  const joinQuizBattle = (battle: BattlePayload) => {
    setQuizQuestions(battle.questions);
    setQuizDifficulty(
      (battle.difficulty as "Βασικό" | "Εξεταστικής" | "Προχωρημένο") || "Εξεταστικής"
    );
    setActiveBattleId(battle.battleId);
    setBattleShared(true);
    setSelectedAnswers({});
    setRevealedHints({});
    setQuizSubmitted(false);
    setShowQuizSetup(false);
  };

  const calculateQuizScore = () => {
    let score = 0;
    quizQuestions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctIndex) score += 1;
    });
    return score;
  };

  const handleQuizSubmit = async () => {
    setQuizSubmitted(true);

    if (activeBattleId && user) {
      const score = calculateQuizScore();
      const total = quizQuestions.length;
      const percentage = Math.round((score / total) * 100);
      const playerName = profile?.full_name || user.email?.split("@")[0] || "Φοιτητής";

      const scorePayload: BattleScorePayload = {
        battleId: activeBattleId,
        player: playerName,
        score,
        total,
        percentage,
      };

      const senderDisplay = profile
        ? `${profile.full_name} (${profile.semester})`
        : playerName;

      const { data } = await supabase
        .from("study_messages")
        .insert([
          {
            course_name: courseName,
            sender_name: senderDisplay,
            message: `${SCORE_PREFIX}${JSON.stringify(scorePayload)}`,
          },
        ])
        .select()
        .single();

      if (data) {
        setPeerMessages((prev) => {
          if (prev.some((m) => m.id === data.id)) return prev;
          const next = [...prev, data];
          prevMsgCountRef.current = next.length;
          return next;
        });
      }
      setIsChatOpen(true);
    }
  };

  const explainWrongAnswersWithTutor = () => {
    const wrongItems = quizQuestions
      .map((q, idx) => ({ q, idx, chosen: selectedAnswers[idx] }))
      .filter((item) => item.chosen !== item.q.correctIndex);

    if (wrongItems.length === 0) return;

    const summaryPrompt =
      `Έκανα ένα Quiz στο μάθημα "${courseName}" και έκανα λάθος στις εξής ερωτήσεις. Εξήγησέ μου αναλυτικά τη θεωρία πίσω από κάθε μία ώστε να το κατανοήσω πλήρως:\n\n` +
      wrongItems
        .map(
          (item, i) =>
            `${i + 1}. **Ερώτηση:** ${item.q.question}\n   - Η δική μου λάθος επιλογή: ${
              item.q.options[item.chosen] ?? "Καμία"
            }\n   - Σωστή απάντηση: ${item.q.options[item.q.correctIndex]}`
        )
        .join("\n\n");

    sendAiMessage(summaryPrompt, `Ανάλυση Λαθών Quiz — ${courseName}`);
  };

  const sendPeerMessage = async () => {
    if (!peerInput.trim() || !user) return;
    const textToSend = peerInput.trim();
    setPeerInput("");
    setChatError("");

    const senderDisplay = profile
      ? `${profile.full_name} (${profile.semester})`
      : user.email?.split("@")[0] || "Φοιτητής";

    const { data, error } = await supabase
      .from("study_messages")
      .insert([
        {
          course_name: courseName,
          sender_name: senderDisplay,
          message: textToSend,
        },
      ])
      .select()
      .single();

    if (error) {
      setChatError("Αποτυχία αποστολής: " + error.message);
      return;
    }

    if (data) {
      setPeerMessages((prev) => {
        if (prev.some((m) => m.id === data.id)) return prev;
        const next = [...prev, data];
        prevMsgCountRef.current = next.length;
        return next;
      });
    }
  };

  const battleScoresMap: Record<string, BattleScorePayload[]> = {};
  peerMessages.forEach((m) => {
    if (m.message.startsWith(SCORE_PREFIX)) {
      try {
        const parsed: BattleScorePayload = JSON.parse(m.message.slice(SCORE_PREFIX.length));
        if (!battleScoresMap[parsed.battleId]) {
          battleScoresMap[parsed.battleId] = [];
        }
        const existingIdx = battleScoresMap[parsed.battleId].findIndex(
          (s) => s.player === parsed.player
        );
        if (existingIdx >= 0) {
          battleScoresMap[parsed.battleId][existingIdx] = parsed;
        } else {
          battleScoresMap[parsed.battleId].push(parsed);
        }
      } catch {
        // Ignore
      }
    }
  });

  Object.keys(battleScoresMap).forEach((bId) => {
    battleScoresMap[bId].sort((a, b) => b.score - a.score || b.percentage - a.percentage);
  });

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Φόρτωση StudyBuddy AI...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-2.5 justify-center mb-2">
            <BookOpen className="text-indigo-400 w-8 h-8" />
            <h1 className="text-2xl font-bold tracking-tight">StudyBuddy AI</h1>
          </div>
          <p className="text-xs text-slate-400 text-center mb-6">
            {isSignUp
              ? "Δημιούργησε το φοιτητικό σου προφίλ για να συνδεθείς με συμφοιτητές"
              : "Συνδέσου στον προσωπικό σου βοηθό μελέτης"}
          </p>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {isSignUp && (
              <>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Ονοματεπώνυμο</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="π.χ. Νίκος Παπαδόπουλος"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Τμήμα / Σχολή</label>
                    <input
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="π.χ. Πληροφορική"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Εξάμηνο</label>
                    <input
                      required
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      placeholder="π.χ. 3ο Εξάμηνο"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="text-xs text-slate-400 block mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@university.gr"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Κωδικός Πρόσβασης</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Τουλάχιστον 6 χαρακτήρες"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 bg-red-950/60 border border-red-800/50 p-2.5 rounded-lg">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer"
            >
              {authSubmitting
                ? "Παρακαλώ περιμένετε..."
                : isSignUp
                ? "Εγγραφή & Είσοδος"
                : "Σύνδεση"}
            </button>
          </form>

          <div className="mt-5 text-center border-t border-slate-800 pt-4">
            <button
              onClick={() => {
                setIsSignUp(!isSignUp);
                setAuthError("");
              }}
              className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              {isSignUp
                ? "Έχεις ήδη λογαριασμό; Σύνδεση"
                : "Νέος φοιτητής; Δημιουργία λογαριασμού"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentCourseData = coursesMap[courseName] || {
    courseName,
    files: [],
    chunkCount: 0,
  };

  const displayedPeers = onlySimilarPeers
    ? onlinePeers.filter((p) => p.id === user.id || p.matchScore >= 80)
    : onlinePeers;

  const squadMatchesCount = onlinePeers.filter(
    (p) => p.id !== user.id && p.matchScore >= 80
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6 pb-20">
      {/* Header */}
      <header className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <BookOpen className="text-indigo-400 w-7 h-7" />
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">StudyBuddy AI</h1>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
              <span>
                {profile?.full_name || user.email} • {profile?.department || "Φοιτητής"} (
                {profile?.semester || "Εξάμηνο"})
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {squadMatchesCount > 0 && (
            <button
              onClick={() => {
                setOnlySimilarPeers(true);
                setIsChatOpen(true);
              }}
              className="flex items-center gap-1.5 bg-amber-950/70 hover:bg-amber-900/70 border border-amber-500/40 rounded-lg px-3 py-1.5 text-xs text-amber-200 transition cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>{squadMatchesCount} Squad Match (Ίδια/Παρόμοια αρχεία)</span>
            </button>
          )}
          <div className="hidden sm:flex items-center gap-2 bg-indigo-950/60 border border-indigo-500/40 rounded-lg px-3.5 py-1.5 text-xs text-indigo-200">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            <span>Ενεργό Μάθημα:</span>
            <strong className="font-semibold text-white">{courseName}</strong>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-red-950/60 border border-slate-700 hover:border-red-800 text-slate-300 hover:text-red-300 px-3 py-1.5 rounded-lg text-xs transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Έξοδος
          </button>
        </div>
      </header>

      {/* Κύριο Workspace 2 Στηλών */}
      <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Αριστερή Στήλη */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Section 1: Έξυπνο Μαζικό Ανέβασμα PDF (Auto-Detect) */}
          <section className="bg-slate-900 border border-indigo-500/40 rounded-xl p-4 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2 text-indigo-300 text-sm">
                <Sparkles className="w-4 h-4 text-amber-400" /> Έξυπνο Ανέβασμα PDF
              </h2>
              <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                Multi-PDF • Auto-Detect
              </span>
            </div>

            <p className="text-[11px] text-slate-400">
              Επίλεξε ένα ή πολλά PDF μαζί: εντοπίζεται αυτόματα το μάθημα για κάθε αρχείο και
              ταξινομούνται στη βιβλιοθήκη σου.
            </p>

            <label className="flex flex-col items-center justify-center border border-dashed border-slate-700 hover:border-indigo-500 rounded-lg p-3.5 cursor-pointer transition bg-slate-950/50">
              <Upload className="w-5 h-5 text-indigo-400 mb-1" />
              <span className="text-xs text-slate-200 text-center">
                {files.length > 0
                  ? `Επιλέχθηκαν ${files.length} αρχεία PDF`
                  : "Επίλεξε ένα ή πολλά PDF σημειώσεων..."}
              </span>
              <input
                type="file"
                accept=".pdf"
                multiple
                onChange={(e) => {
                  const selected = Array.from(e.target.files || []);
                  if (selected.length > 0) {
                    setFiles((prev) => {
                      const existingNames = new Set(prev.map((f) => f.name));
                      const uniqueNew = selected.filter((f) => !existingNames.has(f.name));
                      return [...prev, ...uniqueNew];
                    });
                  }
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>

            {/* Λίστα επιλεγμένων αρχείων πριν το ανέβασμα */}
            {files.length > 0 && (
              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2 space-y-1 max-h-32 overflow-y-auto">
                <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-800/80">
                  <span className="text-[10px] text-slate-400 font-semibold">
                    Ουρά προς ανέβασμα ({files.length})
                  </span>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => setFiles([])}
                      className="text-[10px] text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      Καθαρισμός
                    </button>
                  )}
                </div>
                {files.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs text-slate-300 bg-slate-900 px-2 py-1 rounded"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span className="truncate">{f.name}</span>
                    </div>
                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-500 hover:text-red-400 shrink-0 cursor-pointer"
                        title="Αφαίρεση"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={handlePdfUpload}
              disabled={files.length === 0 || uploading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              {uploading && uploadProgress
                ? `Ανέβασμα ${uploadProgress.current} από ${uploadProgress.total}...`
                : files.length > 1
                ? `Ανέβασμα ${files.length} PDF & Αυτόματη Κατηγοριοποίηση`
                : "Ανέβασμα & Αυτόματη Κατηγοριοποίηση"}
            </button>

            {uploadStatus.text && (
              <p
                className={`text-xs p-2 rounded-lg ${
                  uploadStatus.type === "err"
                    ? "bg-red-950/60 text-red-300 border border-red-800/50"
                    : "bg-emerald-950/60 text-emerald-300 border border-emerald-800/50"
                }`}
              >
                {uploadStatus.text}
              </p>
            )}
          </section>

          {/* Section 2: Μαθήματα & Αρχεία */}
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2 text-slate-200 text-sm">
                <FolderOpen className="w-4 h-4 text-indigo-400" /> Μαθήματα
              </h2>
              <button
                onClick={() => setShowNewCourseBox(!showNewCourseBox)}
                className="text-xs flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2 py-1 rounded-md transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Χειροκίνητο
              </button>
            </div>

            {showNewCourseBox && (
              <div className="flex gap-1.5">
                <input
                  value={newCourseInput}
                  onChange={(e) => setNewCourseInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddCourse()}
                  placeholder="Όνομα μαθήματος..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  onClick={handleAddCourse}
                  className="bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                >
                  OK
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {Object.values(coursesMap).map((c) => {
                const isSelected = c.courseName === courseName;
                return (
                  <button
                    key={c.courseName}
                    onClick={() => handleSelectCourse(c.courseName)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition cursor-pointer ${
                      isSelected
                        ? "bg-indigo-600 text-white font-medium"
                        : "bg-slate-950/60 hover:bg-slate-800 text-slate-300 border border-slate-800/80"
                    }`}
                  >
                    <span className="truncate pr-2">{c.courseName}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
                        isSelected
                          ? "bg-indigo-800 text-indigo-100"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {c.chunkCount > 0 ? `${c.files.length || 1} PDF` : "Κενό"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase text-slate-400 font-semibold">
                  Αρχεία στο «{courseName}»
                </p>
                <span className="text-[10px] text-slate-500">
                  {currentCourseData.chunkCount} chunks
                </span>
              </div>
              {currentCourseData.files.length === 0 ? (
                <p className="text-xs text-slate-500 py-1">
                  Δεν υπάρχουν ακόμα PDF σε αυτό το μάθημα.
                </p>
              ) : (
                <ul className="space-y-1 max-h-28 overflow-y-auto">
                  {currentCourseData.files.map((fName, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/90 px-2.5 py-1.5 rounded border border-slate-800/80"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{fName}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </aside>

        {/* Κεντρικός Χώρος Μελέτης & Παραγωγής Υλικού Εργασιών */}
        <section className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col h-[82vh]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
            <div>
              <h2 className="font-semibold text-base text-indigo-300">
                Χώρος Μελέτης & Εργασιών — {courseName}
              </h2>
              <p className="text-xs text-slate-400">
                Σημειώσεις, τυπολόγια, κώδικας copy-paste & εξαγωγή σε PDF
              </p>
            </div>

            {/* Μπάρα Εργαλείων Παραγωγής Υλικού */}
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() =>
                  sendAiMessage(
                    "Φτιάξε μια αναλυτική και δομημένη περίληψη με ενότητες και bullet points από όλα τα διαθέσιμα PDF του μαθήματος.",
                    `Περίληψη Ύλης — ${courseName}`
                  )
                }
                disabled={aiLoading || quizLoading}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Περίληψη
              </button>

              <button
                onClick={() =>
                  sendAiMessage(
                    `Δημιούργησε ένα πλήρες, οργανωμένο ΤΥΠΟΛΟΓΙΟ (Formula & Reference Sheet) για το μάθημα "${courseName}" με βάση τις σημειώσεις. Ομαδοποίησε τους τύπους ανά ενότητα, γράψε κάθε τύπο καθαρά σε LaTeX ($$...$$), εξήγησε αναλυτικά όλες τις μεταβλητές/σύμβολα, τις μονάδες μέτρησης και τις συνθήκες εφαρμογής τους.`,
                    `Τυπολόγιο — ${courseName}`
                  )
                }
                disabled={aiLoading || quizLoading}
                className="flex items-center gap-1.5 bg-indigo-600/20 hover:bg-indigo-600/40 disabled:opacity-50 text-indigo-200 border border-indigo-500/40 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <Sigma className="w-3.5 h-3.5 text-indigo-400" /> Τυπολόγιο
              </button>

              <button
                onClick={() =>
                  sendAiMessage(
                    `Ετοίμασε ολοκληρωμένο ΑΚΑΔΗΜΑΪΚΟ ΥΛΙΚΟ & ΣΗΜΕΙΩΣΕΙΣ ΓΙΑ ΕΡΓΑΣΙΑ πάνω στο μάθημα "${courseName}". Συμπεριέλαβε: 1) Εισαγωγή & Θεωρητικό Πλαίσιο, 2) Αναλυτική Μεθοδολογία & Βασικές Έννοιες, 3) Συγκριτικό Πίνακα Μεθόδων/Τεχνικών (Πλεονεκτήματα, Μειονεκτήματα, Εφαρμογές), 4) Παραδείγματα Υλοποίησης / Κώδικα / Τύπους, και 5) Αναφορά στα αρχεία πηγής των σημειώσεων.`,
                    `Υλικό Εργασίας — ${courseName}`
                  )
                }
                disabled={aiLoading || quizLoading}
                className="flex items-center gap-1.5 bg-purple-600/20 hover:bg-purple-600/40 disabled:opacity-50 text-purple-200 border border-purple-500/40 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-purple-400" /> Υλικό Εργασίας
              </button>

              <button
                onClick={() =>
                  sendAiMessage(
                    `Γράψε πλήρη, αυτοτελή, καθαρό και 100% έτοιμο για copy-paste κώδικα (συμπεριλαμβανομένων όλων των imports/headers, βοηθητικών συναρτήσεων, παραδείγματος εκτέλεσης main με sample input/output και σχολίων, χωρίς κανένα TODO ή placeholder) για τις βασικές υλοποιήσεις και αλγορίθμους του μαθήματος "${courseName}".`,
                    `Κώδικας & Υλοποίηση — ${courseName}`
                  )
                }
                disabled={aiLoading || quizLoading}
                className="flex items-center gap-1.5 bg-cyan-600/20 hover:bg-cyan-600/40 disabled:opacity-50 text-cyan-200 border border-cyan-500/40 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-cyan-400" /> Κώδικας
              </button>

              <button
                onClick={() => setShowQuizSetup(!showQuizSetup)}
                disabled={aiLoading || quizLoading}
                className="flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/40 disabled:opacity-50 text-emerald-300 border border-emerald-500/40 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                {quizLoading ? "Σύνταξη..." : "Quiz"}
              </button>
            </div>
          </div>

          {showQuizSetup && (
            <div className="mt-3 bg-slate-950 border border-emerald-500/40 rounded-xl p-4 space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Προσαρμογή Τεστ & Quiz Battle
                </span>
                <button
                  onClick={() => setShowQuizSetup(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Επίπεδο Δυσκολίας</label>
                  <select
                    value={quizDifficulty}
                    onChange={(e) =>
                      setQuizDifficulty(
                        e.target.value as "Βασικό" | "Εξεταστικής" | "Προχωρημένο"
                      )
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Βασικό">Βασικό (Ορισμοί & Θεωρία)</option>
                    <option value="Εξεταστικής">Εξεταστικής (Εφαρμογή & Ανάλυση)</option>
                    <option value="Προχωρημένο">Προχωρημένο (Συνδυαστικά & Παγίδες)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Πλήθος Ερωτήσεων</label>
                  <select
                    value={quizCount}
                    onChange={(e) => setQuizCount(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value={5}>5 Ερωτήσεις (Γρήγορο)</option>
                    <option value={8}>8 Ερωτήσεις (Πλήρες)</option>
                    <option value={10}>10 Ερωτήσεις (Προσομοίωση)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Εστίαση σε Ενότητα (Προαιρετικό)
                  </label>
                  <input
                    value={quizTopicFocus}
                    onChange={(e) => setQuizTopicFocus(e.target.value)}
                    placeholder="π.χ. Κληρονομικότητα, SQL..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={generateInteractiveQuiz}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  Έναρξη Quiz ({quizCount} ερωτήσεις)
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-2">
            {/* Διαδραστικό Quiz & Battle */}
            {quizQuestions.length > 0 && (
              <div className="bg-slate-950/90 border border-emerald-500/40 rounded-2xl p-5 space-y-5 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    {activeBattleId ? (
                      <Swords className="w-5 h-5 text-amber-400" />
                    ) : (
                      <Trophy className="w-5 h-5 text-amber-400" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm text-emerald-300">
                          {activeBattleId ? "Shared Quiz Battle" : "Quiz Αυτοαξιολόγησης"} —{" "}
                          {courseName}
                        </h3>
                        <span className="text-[10px] bg-indigo-950 border border-indigo-500/40 text-indigo-300 px-2 py-0.5 rounded-full">
                          {quizDifficulty}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {activeBattleId
                          ? "Το σκορ σου καταγράφεται αυτόματα στο Live Leaderboard του Study Room!"
                          : "Προκάλεσε τους συμφοιτητές σου πατώντας «Quiz Battle» δεξιά"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={shareQuizBattleToRoom}
                      disabled={battleShared}
                      className={`text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                        battleShared
                          ? "bg-amber-950/60 border border-amber-500/40 text-amber-300"
                          : "bg-amber-600 hover:bg-amber-500 text-white shadow-sm"
                      }`}
                    >
                      <Swords className="w-3.5 h-3.5" />
                      {battleShared ? "Ενεργό στο Study Room" : "Quiz Battle"}
                    </button>

                    <button
                      onClick={() => {
                        setQuizQuestions([]);
                        setActiveBattleId(null);
                        setBattleShared(false);
                      }}
                      className="text-xs text-slate-400 hover:text-white flex items-center gap-1 bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Κλείσιμο
                    </button>
                  </div>
                </div>

                {activeBattleId && battleScoresMap[activeBattleId]?.length > 0 && (
                  <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-3.5 space-y-2">
                    <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Medal className="w-4 h-4" /> Ζωντανή Κατάταξη (Leaderboard)
                    </p>
                    <div className="space-y-1.5">
                      {battleScoresMap[activeBattleId].map((entry, idx) => (
                        <div
                          key={entry.player}
                          className="flex items-center justify-between text-xs bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-bold w-5 text-center ${
                                idx === 0
                                  ? "text-amber-400"
                                  : idx === 1
                                  ? "text-slate-300"
                                  : "text-amber-700"
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <span className="text-slate-200 font-medium">{entry.player}</span>
                          </div>
                          <span className="font-bold text-emerald-400">
                            {entry.score}/{entry.total} ({entry.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {quizSubmitted && (
                  <div className="bg-indigo-950/80 border border-indigo-500/50 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-white">
                          Βαθμολογία: {calculateQuizScore()} / {quizQuestions.length} (
                          {Math.round((calculateQuizScore() / quizQuestions.length) * 100)}%)
                        </p>
                        <p className="text-xs text-indigo-200 mt-0.5">
                          {calculateQuizScore() === quizQuestions.length
                            ? "Άριστα! Έχεις κατανοήσει πλήρως τη συγκεκριμένη ύλη."
                            : "Δες παρακάτω τις επεξηγήσεις ή ζήτα από τον AI Tutor να σου αναλύσει τα λάθη."}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {calculateQuizScore() < quizQuestions.length && (
                          <button
                            onClick={explainWrongAnswersWithTutor}
                            className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                          >
                            <BrainCircuit className="w-3.5 h-3.5" /> Εξήγησέ μου τα λάθη
                          </button>
                        )}
                        <button
                          onClick={generateInteractiveQuiz}
                          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Νέο Quiz
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {quizQuestions.map((q, qIdx) => {
                    const userChoice = selectedAnswers[qIdx];
                    const isHintShown = !!revealedHints[qIdx];
                    return (
                      <div
                        key={qIdx}
                        className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase tracking-wider bg-slate-800 text-indigo-300 px-2 py-0.5 rounded font-semibold">
                            {q.topic || `Ενότητα ${qIdx + 1}`}
                          </span>
                          {!quizSubmitted && q.hint && (
                            <button
                              onClick={() =>
                                setRevealedHints((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))
                              }
                              className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                            >
                              <Lightbulb className="w-3.5 h-3.5" />
                              {isHintShown ? "Απόκρυψη Υπόδειξης" : "Υπόδειξη"}
                            </button>
                          )}
                        </div>

                        <div className="text-sm font-semibold text-slate-100 flex gap-2">
                          <span className="text-indigo-400">{qIdx + 1}.</span>
                          <div className="flex-1">
                            <ReactMarkdown
                              remarkPlugins={[remarkMath, remarkGfm]}
                              rehypePlugins={[rehypeKatex]}
                            >
                              {q.question}
                            </ReactMarkdown>
                          </div>
                        </div>

                        {isHintShown && !quizSubmitted && q.hint && (
                          <div className="text-xs bg-amber-950/40 border border-amber-500/30 text-amber-200 px-3 py-2 rounded-lg">
                            <strong>Υπόδειξη:</strong> {q.hint}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = userChoice === optIdx;
                            const isCorrect = q.correctIndex === optIdx;

                            let optionStyle =
                              "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-indigo-500/60";
                            if (!quizSubmitted && isSelected) {
                              optionStyle =
                                "bg-indigo-600/30 border-indigo-500 text-white font-medium";
                            } else if (quizSubmitted) {
                              if (isCorrect) {
                                optionStyle =
                                  "bg-emerald-950/80 border-emerald-500 text-emerald-200 font-medium";
                              } else if (isSelected && !isCorrect) {
                                optionStyle =
                                  "bg-red-950/80 border-red-500 text-red-200 line-through";
                              } else {
                                optionStyle = "bg-slate-950/40 border-slate-800/60 text-slate-500";
                              }
                            }

                            return (
                              <button
                                key={optIdx}
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                }
                                className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition cursor-pointer ${optionStyle}`}
                              >
                                <div className="flex items-center gap-2.5 flex-1">
                                  <span className="font-bold text-slate-400">
                                    {String.fromCharCode(65 + optIdx)}.
                                  </span>
                                  <ReactMarkdown
                                    remarkPlugins={[remarkMath, remarkGfm]}
                                    rehypePlugins={[rehypeKatex]}
                                  >
                                    {opt}
                                  </ReactMarkdown>
                                </div>
                                {quizSubmitted && isCorrect && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                )}
                                {quizSubmitted && isSelected && !isCorrect && (
                                  <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && q.explanation && (
                          <div className="text-xs bg-slate-950 border-l-2 border-amber-400 p-2.5 rounded-r-lg text-slate-300">
                            <strong className="text-amber-300">Επεξήγηση: </strong>
                            <ReactMarkdown
                              remarkPlugins={[remarkMath, remarkGfm]}
                              rehypePlugins={[rehypeKatex]}
                            >
                              {q.explanation}
                            </ReactMarkdown>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!quizSubmitted && (
                  <button
                    onClick={handleQuizSubmit}
                    disabled={Object.keys(selectedAnswers).length < quizQuestions.length}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer"
                  >
                    {Object.keys(selectedAnswers).length < quizQuestions.length
                      ? `Απάντησε σε όλες τις ερωτήσεις (${Object.keys(selectedAnswers).length}/${
                          quizQuestions.length
                        })`
                      : activeBattleId
                      ? "Υποβολή & Αποστολή Σκορ στο Battle"
                      : "Υποβολή & Βαθμολογία"}
                  </button>
                )}
              </div>
            )}

            {/* Empty State */}
            {aiMessages.length === 0 && quizQuestions.length === 0 && !quizLoading && (
              <div className="text-center text-slate-400 text-sm mt-14 max-w-lg mx-auto space-y-2.5">
                <BookOpen className="w-10 h-10 text-indigo-400/50 mx-auto mb-2" />
                <p className="font-medium text-slate-200">
                  Έτοιμοι για μελέτη, κώδικα & εργασίες στο μάθημα «{courseName}»
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Χρησιμοποίησε τα εργαλεία πάνω δεξιά για **Περίληψη**, **Τυπολόγιο**, **Υλικό
                  Εργασίας**, **Κώδικα** (έτοιμο για copy-paste) ή **Quiz**, και κατέβασε
                  οποιοδήποτε αποτέλεσμα σε **PDF**!
                </p>
              </div>
            )}

            {/* Μηνύματα AI Tutor με Κουμπιά Εξαγωγής PDF, Αντιγραφής & Production Code Blocks */}
            {aiMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white ml-12 whitespace-pre-wrap"
                    : "bg-slate-800/90 border border-slate-700/60 text-slate-100 mr-4"
                }`}
              >
                {msg.role === "user" ? (
                  msg.text
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-700/70">
                      <span className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5" />
                        {msg.title || `Σημειώσεις — ${courseName}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => copyMarkdownText(idx, msg.text)}
                          className="flex items-center gap-1 text-[11px] bg-slate-900 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-md transition cursor-pointer"
                          title="Αντιγραφή ολόκληρης της απάντησης"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" /> Αντιγράφηκε
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Αντιγραφή
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => exportMessageToPdf(idx, msg.title)}
                          className="flex items-center gap-1 text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 rounded-md font-medium transition cursor-pointer"
                          title="Αποθήκευση ως PDF"
                        >
                          <Download className="w-3 h-3" /> Λήψη PDF
                        </button>
                      </div>
                    </div>

                    <div
                      ref={(el) => {
                        messageRefs.current[idx] = el;
                      }}
                    >
                      <ReactMarkdown
                        remarkPlugins={[remarkMath, remarkGfm]}
                        rehypePlugins={[rehypeKatex]}
                        components={{
                          h1: ({ ...props }) => (
                            <h1
                              className="text-lg font-bold text-indigo-300 mt-4 mb-2 border-b border-slate-700 pb-1"
                              {...props}
                            />
                          ),
                          h2: ({ ...props }) => (
                            <h2
                              className="text-base font-bold text-indigo-300 mt-3.5 mb-1.5"
                              {...props}
                            />
                          ),
                          h3: ({ ...props }) => (
                            <h3
                              className="text-sm font-semibold text-emerald-300 mt-3 mb-1"
                              {...props}
                            />
                          ),
                          p: ({ ...props }) => (
                            <p className="mb-2.5 last:mb-0 leading-relaxed" {...props} />
                          ),
                          ul: ({ ...props }) => (
                            <ul className="list-disc pl-5 mb-2.5 space-y-1" {...props} />
                          ),
                          ol: ({ ...props }) => (
                            <ol className="list-decimal pl-5 mb-2.5 space-y-1" {...props} />
                          ),
                          li: ({ ...props }) => <li className="text-slate-200" {...props} />,
                          strong: ({ ...props }) => (
                            <strong className="font-semibold text-amber-300" {...props} />
                          ),
                          blockquote: ({ ...props }) => (
                            <blockquote
                              className="border-l-4 border-indigo-500 bg-slate-900/70 pl-3 py-1.5 my-2.5 italic text-slate-300 rounded-r-lg"
                              {...props}
                            />
                          ),
                          table: ({ ...props }) => (
                            <div className="overflow-x-auto my-3 rounded-lg border border-slate-700">
                              <table
                                className="w-full text-left text-xs border-collapse"
                                {...props}
                              />
                            </div>
                          ),
                          thead: ({ ...props }) => (
                            <thead className="bg-slate-900 text-indigo-300" {...props} />
                          ),
                          th: ({ ...props }) => (
                            <th
                              className="p-2 border-b border-slate-700 font-semibold"
                              {...props}
                            />
                          ),
                          td: ({ ...props }) => (
                            <td className="p-2 border-b border-slate-800" {...props} />
                          ),
                          pre: ({ children }) => <>{children}</>,
                          code: ({ className, children, ...props }) => {
                            const codeString = String(children).replace(/\n$/, "");
                            const langMatch = /language-(\w+)/.exec(className || "");
                            const isMultiline =
                              Boolean(langMatch) || codeString.includes("\n");

                            if (isMultiline) {
                              const langLabel = langMatch ? langMatch[1].toUpperCase() : "CODE";
                              const isThisCopied = copiedCodeBlock === codeString;

                              return (
                                <div className="my-3.5 rounded-xl overflow-hidden border border-slate-700 bg-[#0a0f1d] shadow-lg">
                                  <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 border-b border-slate-800 text-[11px]">
                                    <span className="font-mono font-bold tracking-wider text-cyan-400">
                                      {langLabel}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(codeString);
                                        setCopiedCodeBlock(codeString);
                                        setTimeout(() => setCopiedCodeBlock(null), 2000);
                                      }}
                                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                                        isThisCopied
                                          ? "bg-emerald-600/30 text-emerald-300 border border-emerald-500/40"
                                          : "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                                      }`}
                                    >
                                      {isThisCopied ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" /> Copy Code
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <pre className="p-4 overflow-x-auto text-[13px] leading-6 text-slate-100 font-mono whitespace-pre select-all">
                                    <code className={className} {...props}>
                                      {codeString}
                                    </code>
                                  </pre>
                                </div>
                              );
                            }

                            return (
                              <code
                                className="bg-slate-950 border border-slate-800 text-amber-300 px-1.5 py-0.5 rounded text-xs font-mono"
                                {...props}
                              >
                                {children}
                              </code>
                            );
                          },
                        }}
                      >
                        {msg.text}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {(aiLoading || quizLoading) && (
              <p className="text-xs text-indigo-400 animate-pulse">
                {quizLoading
                  ? `Σύνταξη ${quizCount} ουσιαστικών ερωτήσεων (${quizDifficulty}) από τις σημειώσεις σου...`
                  : "Σύνθεση υλικού, κώδικα & σημειώσεων από τα PDF του μαθήματος..."}
              </p>
            )}
            <div ref={aiEndRef} />
          </div>

          <div className="flex gap-2 pt-3.5 border-t border-slate-800">
            <input
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendAiMessage()}
              placeholder={`Ζήτα κώδικα, σημειώσεις, τύπους ή βοήθεια εργασίας στο «${courseName}»...`}
              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => sendAiMessage()}
              disabled={aiLoading || quizLoading}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-4 py-2.5 rounded-lg transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* FLOATING POP-UP LIVE STUDY ROOM & SMART SQUADS */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
        {isChatOpen && (
          <div className="mb-3 w-80 sm:w-96 h-[510px] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="bg-slate-800/90 px-4 py-3 border-b border-slate-700">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" />
                  <span className="font-semibold text-sm text-emerald-300">Smart Study Squads</span>
                  <span className="text-[11px] bg-emerald-950 border border-emerald-700/60 text-emerald-300 px-2 py-0.5 rounded-full">
                    {onlinePeers.length} Online
                  </span>
                </div>
                <button
                  onClick={() => setIsChatOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-700 transition cursor-pointer"
                  title="Ελαχιστοποίηση"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-between mt-1">
                <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{courseName}</p>
                <button
                  onClick={() => setOnlySimilarPeers(!onlySimilarPeers)}
                  className={`text-[10px] px-2 py-0.5 rounded-full border transition cursor-pointer ${
                    onlySimilarPeers
                      ? "bg-amber-500/20 border-amber-400 text-amber-200 font-semibold"
                      : "bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {onlySimilarPeers ? "Μόνο Ίδια Αρχεία (ON)" : "Φίλτρο: Ίδια Αρχεία"}
                </button>
              </div>

              {displayedPeers.length > 0 && (
                <div className="flex flex-col gap-1 mt-2 max-h-24 overflow-y-auto pr-1">
                  {displayedPeers.map((peer) => {
                    const isSelf = peer.id === user.id;
                    const isHighMatch = !isSelf && peer.matchScore >= 80;
                    return (
                      <div
                        key={peer.id}
                        className={`flex items-center justify-between text-[10px] px-2.5 py-1 rounded-lg border ${
                          isHighMatch
                            ? "bg-amber-950/40 border-amber-500/40 text-amber-100"
                            : "bg-slate-900 border-slate-700/80 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 truncate pr-1">
                          <Circle className="w-1.5 h-1.5 fill-emerald-400 text-emerald-400 shrink-0" />
                          <span className="font-medium truncate">{peer.full_name}</span>
                          {!isSelf && (
                            <span
                              title={peer.sharedFileName || peer.matchReason}
                              className={`px-1.5 py-0.2 rounded text-[9px] shrink-0 ${
                                isHighMatch
                                  ? "bg-amber-500/20 text-amber-300 font-semibold"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {peer.matchReason}
                            </span>
                          )}
                        </div>
                        {!isSelf && (
                          <span
                            className={`font-bold shrink-0 ${
                              isHighMatch ? "text-amber-400" : "text-emerald-400"
                            }`}
                          >
                            {peer.matchScore}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {chatError && (
              <div className="m-2 p-2 bg-red-950/70 border border-red-800 rounded-lg text-xs text-red-300 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{chatError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {peerMessages.length === 0 && !chatError && (
                <div className="text-center text-slate-500 text-xs mt-10 px-4">
                  Κανένα μήνυμα ακόμα για το «{courseName}». Στείλε μήνυμα στους συμφοιτητές που
                  έχουν τα ίδια αρχεία!
                </div>
              )}

              {peerMessages.map((m, idx) => {
                if (m.message.startsWith(BATTLE_PREFIX)) {
                  try {
                    const battle: BattlePayload = JSON.parse(
                      m.message.slice(BATTLE_PREFIX.length)
                    );
                    const scores = battleScoresMap[battle.battleId] || [];
                    const isCurrentlyPlaying = activeBattleId === battle.battleId;

                    return (
                      <div
                        key={m.id || idx}
                        className="bg-gradient-to-br from-amber-950/80 to-indigo-950/80 border border-amber-500/50 rounded-xl p-3 space-y-2 shadow-md"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                            <Swords className="w-3.5 h-3.5" /> QUIZ BATTLE
                          </span>
                          <span className="text-[10px] bg-slate-900/80 text-indigo-300 px-2 py-0.5 rounded-full">
                            {battle.difficulty} • {battle.questions.length} ερ.
                          </span>
                        </div>

                        <p className="text-xs text-slate-200">
                          Ο/Η <strong className="text-white">{battle.creator}</strong> προκαλεί
                          τους συμφοιτητές σε Quiz!
                        </p>

                        {scores.length > 0 && (
                          <div className="bg-slate-950/70 rounded-lg p-2 space-y-1">
                            <p className="text-[10px] uppercase text-amber-400 font-semibold">
                              Κατάταξη:
                            </p>
                            {scores.map((s, sIdx) => (
                              <div
                                key={s.player}
                                className="flex justify-between text-[11px] text-slate-200"
                              >
                                <span>
                                  {sIdx === 0 ? "🏆" : `${sIdx + 1}.`} {s.player}
                                </span>
                                <span className="font-bold text-emerald-400">
                                  {s.score}/{s.total} ({s.percentage}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={() => joinQuizBattle(battle)}
                          className={`w-full py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            isCurrentlyPlaying
                              ? "bg-emerald-700/60 text-emerald-200 border border-emerald-500/40"
                              : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                          }`}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {isCurrentlyPlaying ? "Ενεργό στον χώρο μελέτης" : "Αποδοχή & Παίξε"}
                        </button>
                      </div>
                    );
                  } catch {
                    return null;
                  }
                }

                if (m.message.startsWith(SCORE_PREFIX)) {
                  try {
                    const scoreData: BattleScorePayload = JSON.parse(
                      m.message.slice(SCORE_PREFIX.length)
                    );
                    return (
                      <div
                        key={m.id || idx}
                        className="bg-emerald-950/50 border border-emerald-500/30 rounded-lg px-3 py-1.5 text-[11px] text-emerald-200 flex items-center justify-between"
                      >
                        <span>
                          🏅 <strong>{scoreData.player}</strong> ολοκλήρωσε το Battle!
                        </span>
                        <span className="font-bold text-amber-300">
                          {scoreData.score}/{scoreData.total} ({scoreData.percentage}%)
                        </span>
                      </div>
                    );
                  } catch {
                    return null;
                  }
                }

                const isMe = profile
                  ? m.sender_name.startsWith(profile.full_name)
                  : m.sender_name === user.email?.split("@")[0];
                return (
                  <div
                    key={m.id || idx}
                    className={`p-2 rounded-xl text-xs ${
                      isMe
                        ? "bg-emerald-950/70 border border-emerald-700/40 ml-6"
                        : "bg-slate-800 mr-6"
                    }`}
                  >
                    <span className="text-[11px] font-semibold text-emerald-400 block mb-0.5">
                      {m.sender_name}
                    </span>
                    <span className="text-slate-200 break-words">{m.message}</span>
                  </div>
                );
              })}
              <div ref={peerEndRef} />
            </div>

            <div className="p-2.5 bg-slate-950/80 border-t border-slate-800 flex gap-1.5">
              <input
                value={peerInput}
                onChange={(e) => setPeerInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendPeerMessage()}
                placeholder="Μήνυμα στην ομάδα μελέτης..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-500"
              />
              <button
                onClick={sendPeerMessage}
                className="bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <button
          onClick={() => {
            setIsChatOpen(!isChatOpen);
            if (!isChatOpen) setUnreadCount(0);
          }}
          className="relative flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-3 rounded-full shadow-lg shadow-emerald-950/50 transition cursor-pointer"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-sm font-medium">Study Squads</span>
          <span className="text-xs bg-emerald-800 px-2 py-0.5 rounded-full">
            {onlinePeers.length}
          </span>
          {unreadCount > 0 && !isChatOpen && (
            <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center animate-bounce">
              {unreadCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}