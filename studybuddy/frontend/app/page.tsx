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

const DEFAULT_COURSES = [
  "Αντικειμενοστρεφής Προγραμματισμός",
  "Βάσεις Δεδομένων",
  "Δίκτυα Υπολογιστών",
  "Τεχνητή Νοημοσύνη",
];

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

  // PDF Upload State
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ type: "ok" | "err" | ""; text: string }>({
    type: "",
    text: "",
  });

  // AI Agent State
  const [aiMessages, setAiMessages] = useState<{ role: "user" | "ai"; text: string }[]>([]);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // Floating Pop-up Study Room State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [onlinePeers, setOnlinePeers] = useState<StudentProfile[]>([]);
  const [peerMessages, setPeerMessages] = useState<ChatMessage[]>([]);
  const [peerInput, setPeerInput] = useState("");
  const [chatError, setChatError] = useState("");

  const aiEndRef = useRef<HTMLDivElement>(null);
  const peerEndRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef<number>(0);
  const isChatOpenRef = useRef<boolean>(isChatOpen);

  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) setUnreadCount(0);
  }, [isChatOpen]);

  // 1. Έλεγχος ενεργής συνεδρίας (Auth Session)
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

  // 2. Φόρτωση όλων των Μαθημάτων & ανεβασμένων PDFs από τη βάση (documents)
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
    setUnreadCount(0);
    prevMsgCountRef.current = 0;
  };

  const handleSelectCourse = (selected: string) => {
    if (selected === courseName) return;
    setCourseName(selected);
    setAiMessages([]);
    setUnreadCount(0);
    prevMsgCountRef.current = 0;
  };

  // Χειρισμός Σύνδεσης / Εγγραφής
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
    setPeerMessages([]);
  };

  // Auto-scroll
  useEffect(() => {
    aiEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiMessages, aiLoading]);

  useEffect(() => {
    if (isChatOpen) {
      peerEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [peerMessages.length, isChatOpen]);

  // 3. Peer Matching & Online Presence Heartbeat (κάθε 10 δευτερόλεπτα)
  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    const syncPresence = async () => {
      await supabase
        .from("student_profiles")
        .update({
          active_course: courseName,
          last_seen: new Date().toISOString(),
        })
        .eq("id", user.id);

      const activeThreshold = new Date(Date.now() - 45 * 1000).toISOString();
      const { data } = await supabase
        .from("student_profiles")
        .select("*")
        .eq("active_course", courseName)
        .gte("last_seen", activeThreshold);

      if (isMounted && data) {
        setOnlinePeers(data);
      }
    };

    syncPresence();
    const presenceInterval = setInterval(syncPresence, 10000);

    return () => {
      isMounted = false;
      clearInterval(presenceInterval);
    };
  }, [user, courseName]);

  // 4. Συγχρονισμός Pop-up Live Study Room (HTTPS Polling κάθε 2 δευτερόλεπτα)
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

  // Ανέβασμα PDF στο n8n
  const handlePdfUpload = async () => {
    if (!file) return;
    setUploading(true);
    setUploadStatus({ type: "ok", text: "Επεξεργασία & ευρετηρίαση PDF..." });

    const formData = new FormData();
    formData.append("data", file);
    formData.append("course_name", courseName);
    formData.append("file_name", file.name);

    try {
      const res = await fetch(process.env.NEXT_PUBLIC_N8N_UPLOAD_URL!, {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        setUploadStatus({
          type: "ok",
          text: `Το «${file.name}» προστέθηκε στο μάθημα!`,
        });
        setCoursesMap((prev) => {
          const existing = prev[courseName] || { courseName, files: [], chunkCount: 0 };
          const updatedFiles = existing.files.includes(file.name)
            ? existing.files
            : [...existing.files, file.name];
          return {
            ...prev,
            [courseName]: {
              ...existing,
              files: updatedFiles,
              chunkCount: existing.chunkCount + 1,
            },
          };
        });
        setFile(null);
        setTimeout(fetchCourseLibrary, 2500);
      } else {
        setUploadStatus({
          type: "err",
          text: "Σφάλμα κατά το ανέβασμα. Έλεγξε το workflow στο n8n.",
        });
      }
    } catch {
      setUploadStatus({
        type: "err",
        text: "Αποτυχία σύνδεσης. Τρέχει το n8n στη θύρα 5678;",
      });
    }
    setUploading(false);
  };

  // Ερώτηση στον StudyBuddy AI Agent (με έλεγχο ύπαρξης PDF στο μάθημα)
  const sendAiMessage = async (customPrompt?: string) => {
    const query = customPrompt || aiInput;
    if (!query.trim() || aiLoading) return;

    setAiMessages((prev) => [...prev, { role: "user", text: query }]);
    if (!customPrompt) setAiInput("");

    // Έλεγχος αν το τρέχον μάθημα έχει ανεβασμένο υλικό (PDF)
    const courseData = coursesMap[courseName];
    if (!courseData || courseData.chunkCount === 0) {
      setAiMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: `Δεν υπάρχει ακόμα ανεβασμένο υλικό (PDF) για το μάθημα **«${courseName}»**. Ανέβασε πρώτα ένα PDF από το μενού αριστερά για να μπορώ να απαντήσω πάνω στην ύλη του.`,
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
        { role: "ai", text: data.reply || "Δεν ελήφθη απάντηση από τον Agent." },
      ]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        { role: "ai", text: "Σφάλμα επικοινωνίας με τον AI Agent." },
      ]);
    }
    setAiLoading(false);
  };

  // Αποστολή Μηνύματος στο Pop-up Live Study Room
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

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Φόρτωση StudyBuddy AI...
      </div>
    );
  }

  // Οθόνη Σύνδεσης / Εγγραφής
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

      {/* Κύριο Workspace 2 Στηλών: Αριστερά Μαθήματα & Υλικό (4 cols) | Δεξιά Μελέτη & AI Tutor (8 cols) */}
      <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Αριστερή Στήλη: Ενότητες Μαθημάτων & Βιβλιοθήκη PDFs */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Section 1: Μαθήματα */}
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold flex items-center gap-2 text-slate-200 text-sm">
                <FolderOpen className="w-4 h-4 text-indigo-400" /> Μαθήματα
              </h2>
              <button
                onClick={() => setShowNewCourseBox(!showNewCourseBox)}
                className="text-xs flex items-center gap-1 bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 px-2 py-1 rounded-md transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Νέο Μάθημα
              </button>
            </div>

            {showNewCourseBox && (
              <div className="flex gap-1.5 mb-3">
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
                  Προσθήκη
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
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
          </section>

          {/* Section 2: Βιβλιοθήκη PDF & Ανέβασμα για το Επιλεγμένο Μάθημα */}
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3.5">
            <h2 className="font-semibold flex items-center justify-between text-slate-200 text-sm">
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" /> Υλικό Μαθήματος
              </span>
              <span className="text-[11px] text-slate-400">
                {currentCourseData.chunkCount} τμήματα ύλης
              </span>
            </h2>

            {/* Λίστα PDF που έχουν ανέβει για αυτό το μάθημα */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
              <p className="text-[11px] uppercase text-slate-400 font-semibold">
                Διαθέσιμα Αρχεία στο «{courseName}»
              </p>
              {currentCourseData.files.length === 0 ? (
                <p className="text-xs text-slate-500 py-1">
                  Δεν έχουν ανέβει ακόμα PDF για αυτό το μάθημα.
                </p>
              ) : (
                <ul className="space-y-1 max-h-32 overflow-y-auto">
                  {currentCourseData.files.map((fName, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/90 px-2.5 py-1.5 rounded border border-slate-800/80"
                    >
                      <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span className="truncate">{fName}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Ανέβασμα νέου PDF στο μάθημα */}
            <label className="flex flex-col items-center justify-center border border-dashed border-slate-700 hover:border-indigo-500 rounded-lg p-3.5 cursor-pointer transition bg-slate-950/40">
              <Upload className="w-5 h-5 text-slate-400 mb-1" />
              <span className="text-xs text-slate-300 text-center truncate max-w-full">
                {file ? file.name : `Πρόσθεσε PDF στο «${courseName}»`}
              </span>
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <button
              onClick={handlePdfUpload}
              disabled={!file || uploading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 py-2 rounded-lg text-xs font-medium transition cursor-pointer"
            >
              {uploading ? "Επεξεργασία & Ευρετηρίαση..." : "Ανέβασμα στο Μάθημα"}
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
        </aside>

        {/* Κεντρικός Χώρος Μελέτης (AI Tutor & Εργαλεία Ανάλυσης Ύλης) */}
        <section className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col h-[80vh]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
            <div>
              <h2 className="font-semibold text-base text-indigo-300">
                Χώρος Μελέτης — {courseName}
              </h2>
              <p className="text-xs text-slate-400">
                Ο AI Tutor αντλεί απαντήσεις συνδυάζοντας όλα τα PDF του μαθήματος
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  sendAiMessage(
                    "Φτιάξε μια αναλυτική και δομημένη περίληψη με ενότητες και bullet points από όλα τα διαθέσιμα PDF του μαθήματος."
                  )
                }
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Περίληψη Ύλης
              </button>
              <button
                onClick={() =>
                  sendAiMessage(
                    "Δημιούργησε ένα διαδραστικό τεστ αυτοαξιολόγησης 5 ερωτήσεων πολλαπλής επιλογής πάνω σε όλο το υλικό του μαθήματος."
                  )
                }
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-400" /> Τεστ Αυτοαξιολόγησης
              </button>
            </div>
          </div>

          {/* Περιοχή Ανάγνωσης & Συνομιλίας με τον AI Tutor (Rich Markdown & LaTeX) */}
          <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-2">
            {aiMessages.length === 0 && (
              <div className="text-center text-slate-400 text-sm mt-16 max-w-md mx-auto space-y-2">
                <BookOpen className="w-10 h-10 text-indigo-400/50 mx-auto mb-2" />
                <p className="font-medium text-slate-200">
                  Έτοιμοι για διάβασμα στο μάθημα «{courseName}»
                </p>
                <p className="text-xs text-slate-500">
                  Πάτα «Περίληψη Ύλης» για να μελετήσεις τις σημειώσεις, κάνε μια συγκεκριμένη
                  ερώτηση ή άνοιξε το Live Study Room κάτω δεξιά για να μιλήσεις με συμφοιτητές.
                </p>
              </div>
            )}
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
                  <ReactMarkdown
                    remarkPlugins={[remarkMath, remarkGfm]}
                    rehypePlugins={[rehypeKatex]}
                    components={{
                      h1: ({ ...props }) => (
                        <h1
                          className="text-lg font-bold text-indigo-300 mt-3 mb-2 border-b border-slate-700 pb-1"
                          {...props}
                        />
                      ),
                      h2: ({ ...props }) => (
                        <h2 className="text-base font-bold text-indigo-300 mt-3 mb-1.5" {...props} />
                      ),
                      h3: ({ ...props }) => (
                        <h3 className="text-sm font-semibold text-emerald-300 mt-2.5 mb-1" {...props} />
                      ),
                      p: ({ ...props }) => <p className="mb-2.5 last:mb-0" {...props} />,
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
                          <table className="w-full text-left text-xs border-collapse" {...props} />
                        </div>
                      ),
                      thead: ({ ...props }) => (
                        <thead className="bg-slate-900 text-indigo-300" {...props} />
                      ),
                      th: ({ ...props }) => (
                        <th className="p-2 border-b border-slate-700 font-semibold" {...props} />
                      ),
                      td: ({ ...props }) => <td className="p-2 border-b border-slate-800" {...props} />,
                      code: ({ className, children, ...props }) => {
                        const isBlock = className?.includes("language-");
                        return isBlock ? (
                          <pre className="bg-slate-950 border border-slate-700/80 rounded-lg p-3 my-2.5 overflow-x-auto text-xs text-emerald-300 font-mono">
                            <code className={className} {...props}>
                              {children}
                            </code>
                          </pre>
                        ) : (
                          <code
                            className="bg-slate-950 text-amber-300 px-1.5 py-0.5 rounded text-xs font-mono"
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
                )}
              </div>
            ))}
            {aiLoading && (
              <p className="text-xs text-indigo-400 animate-pulse">
                Μελέτη & σύνθεση απάντησης από τα PDF του μαθήματος...
              </p>
            )}
            <div ref={aiEndRef} />
          </div>

          <div className="flex gap-2 pt-3.5 border-t border-slate-800">
            <input
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendAiMessage()}
              placeholder={`Ρώτησε οτιδήποτε για το μάθημα «${courseName}»...`}
              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => sendAiMessage()}
              disabled={aiLoading}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-4 py-2.5 rounded-lg transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* FLOATING POP-UP LIVE STUDY ROOM (Κάτω Δεξιά Γωνία) */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
        {isChatOpen && (
          <div className="mb-3 w-80 sm:w-96 h-[460px] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Pop-up Header */}
            <div className="bg-slate-800/90 px-4 py-3 border-b border-slate-700">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" />
                  <span className="font-semibold text-sm text-emerald-300">Live Study Room</span>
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
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{courseName}</p>

              {/* Online Συμφοιτητές στο ίδιο μάθημα */}
              {onlinePeers.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2 max-h-14 overflow-y-auto">
                  {onlinePeers.map((peer) => (
                    <span
                      key={peer.id}
                      title={`${peer.department} — ${peer.semester}`}
                      className="inline-flex items-center gap-1 text-[10px] bg-slate-900 border border-slate-700 px-2 py-0.5 rounded-full text-slate-200"
                    >
                      <Circle className="w-1.5 h-1.5 fill-emerald-400 text-emerald-400" />
                      {peer.full_name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {chatError && (
              <div className="m-2 p-2 bg-red-950/70 border border-red-800 rounded-lg text-xs text-red-300 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{chatError}</span>
              </div>
            )}

            {/* Μηνύματα Συμφοιτητών */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {peerMessages.length === 0 && !chatError && (
                <div className="text-center text-slate-500 text-xs mt-12 px-4">
                  Κανένα μήνυμα ακόμα για το «{courseName}». Στείλε μήνυμα στους συμφοιτητές που
                  διαβάζουν τώρα!
                </div>
              )}
              {peerMessages.map((m, idx) => {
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

            {/* Input Chat */}
            <div className="p-2.5 bg-slate-950/80 border-t border-slate-800 flex gap-1.5">
              <input
                value={peerInput}
                onChange={(e) => setPeerInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendPeerMessage()}
                placeholder="Μήνυμα στους συμφοιτητές..."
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

        {/* Floating Toggle Button κάτω δεξιά */}
        <button
          onClick={() => {
            setIsChatOpen(!isChatOpen);
            if (!isChatOpen) setUnreadCount(0);
          }}
          className="relative flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-3 rounded-full shadow-lg shadow-emerald-950/50 transition cursor-pointer"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-sm font-medium">Study Room</span>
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