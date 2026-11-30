# StudyBuddy AI

AI-powered πλατφόρμα μελέτης, ανάλυσης σημειώσεων PDF, αυτοαξιολόγησης και συνεργατικής μάθησης (Peer Matching & Live Study Room).

## Αρχιτεκτονική
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **AI & Orchestration:** n8n (Self-hosted Docker) + Google Gemini (`gemini-3.5-flash-lite` & `gemini-embedding-001`)
- **Database & Auth:** Supabase (PostgreSQL, `pgvector` 3072d, Supabase Auth)

## Γρήγορη Εκκίνηση
1. Τρέξε το `supabase/schema.sql` στο SQL Editor του Supabase project σου.
2. Δημιούργησε το αρχείο `frontend/.env.local` με τα keys του Supabase και τα webhook URLs του n8n.
3. Εκκίνησε τις υπηρεσίες με Docker:
   ```bash
   docker compose up -d --build