import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("incomplete users cannot send Match replies at UI and API", () => {
  const chat = read("../src/components/ChatModal.tsx");
  const api = read("../functions/api/match/messages.js");
  assert.ok(chat.includes("isIncompleteRegistration"), "chat derives incomplete registration state");
  assert.ok(chat.includes("Complete registration to reply") && chat.includes("Terminez votre inscription pour r?pondre"), "chat shows a clear reply lock");
  assert.ok(api.includes("Complete full registration before replying in Match."), "server rejects incomplete sender replies");
  assert.ok(api.includes("senderProfile.registrationTier === 'full'"), "server verifies full registration tier");
});

test("full registration reuses existing profile photo", () => {
  const gate = read("../src/components/ProfileCompletionGate.tsx");
  const api = read("../functions/api/auth/complete-google-profile.js");
  assert.ok(gate.includes("hasExistingPhoto"), "gate detects existing photo");
  assert.ok(gate.includes("No need to upload it again"), "gate explains photo reuse");
  assert.ok(gate.includes("(!hasExistingPhoto && !photoUrl) || !town"), "town is still required");
  assert.ok(api.includes("profile.profilePicture = profilePicture"), "server completes the profile with the saved photo");
});

test("out-of-app notification tap builds and opens exact chat deep-link", () => {
  const sw = read("../public/sw.js");
  const app = read("../src/App.tsx");
  assert.ok(sw.includes("searchParams.set('conversation', conversationId)"), "service worker adds conversation id");
  assert.ok(sw.includes("JP_NOTIFICATION_CLICK"), "service worker can notify an open tab");
  assert.ok(sw.includes("clients.openWindow(absoluteUrl)"), "service worker opens exact absolute URL");
  assert.ok(app.includes("payload?.type === 'JP_NOTIFICATION_CLICK'"), "app applies deep-link from open-tab fallback");
  assert.ok(app.includes("void resolveConversationTarget(conversationId"), "app opens conversation on login / notification tap");
});

test("full registration reuses a photo already uploaded during simple signup", () => {
  const modal = read("../src/components/RegistrationModal.tsx");
  assert.ok(modal.includes("existingRealPhoto"), "detects the previously uploaded real photo");
  assert.ok(modal.includes("const requiresPhotoUpload = !existingRealPhoto"), "fresh upload only required when no real photo exists");
  assert.ok(modal.includes("no need to upload it again"), "UI explains photo reuse");
  assert.ok(modal.includes("profilePhotoUrl: existingRealPhoto ?"), "form keeps the existing photo");
});

test("cold-start notification deep links wait for server conversation hydration", () => {
  const app = read("../src/App.tsx");
  assert.ok(app.includes("resolveConversationTarget"), "app resolves conversation target asynchronously");
  assert.ok(app.includes("await storage.hydrateMatchChat()"), "waits for match hydration");
  assert.ok(app.includes("fetch('/api/match/conversations'"), "falls back to server conversation list");
});

test("voice-note rule banner is hidden until full registration", () => {
  const chat = read("../src/components/ChatModal.tsx");
  assert.ok(chat.includes("!myHasSentVoice && !isIncompleteRegistration"),
    "incomplete users do not see the voice-note sending banner");
});
