import { connection } from "next/server";
import Companion from "../components/Companion";
export default async function Page() {
  await connection();
  return <Companion submissionLabEnabled={Boolean(process.env.COMPANION_SUBMISSION_LAB_ROOT)}
    trackAutoAvailable={Boolean(process.env.JOB_APPLY_QA_TRACK_STORE)} />;
}
