
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [validSession, setValidSession] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    const checkRecoverySession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (!mounted) return;

        if (error || !data.session) {
          setValidSession(false);
        } else {
          setValidSession(true);
        }
      } catch {
        if (mounted) {
          setValidSession(false);
        }
      } finally {
        if (mounted) {
          setCheckingSession(false);
        }
      }
    };

    checkRecoverySession();

    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("Your password must contain at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session) {
        setValidSession(false);
        setError("Your recovery session has expired. Please request a new reset link.");
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      // End the recovery session so the user signs in again with the new password.
      const { error: signOutError } = await supabase.auth.signOut();

      if (signOutError) {
        console.error("Sign-out after password reset failed:", signOutError);
      }

      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      console.error("Password update failed:", err);
      setError("Something went wrong while updating your password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <main className="min-h-screen bg-black flex items-center justify-center px-5">
        <p className="text-gray-300 text-sm">Verifying your recovery link...</p>
      </main>
    );
  }

  if (!validSession && !success) {
    return (
      <main className="min-h-screen bg-black flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 sm:p-10 text-center">
          <h1 className="text-white text-2xl font-light mb-4">
            Recovery Link Invalid
          </h1>

          <p className="text-gray-400 text-sm leading-relaxed mb-7">
            This recovery link may have expired or already been used.
            Please request a new password reset link.
          </p>

          <Link
            href="/forgot-password"
            className="inline-block bg-[#6b4e31] hover:bg-[#825f3c] text-white font-bold text-sm tracking-widest px-8 py-3 rounded-full transition-colors"
          >
            REQUEST NEW LINK
          </Link>
        </div>
      </main>
    );
  }

  if (success) {
    return (
      <main className="min-h-screen bg-black flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 sm:p-10 text-center">
          <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mx-auto mb-6">
            <svg
              className="w-8 h-8 text-green-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>

          <h1 className="text-white text-2xl font-light mb-3">
            Password Updated!
          </h1>

          <p className="text-gray-400 text-sm leading-relaxed mb-7">
            Your password has been changed successfully. You can now log in
            using your existing username and your new password.
          </p>

          <Link
            href="/"
            className="inline-block bg-[#6b4e31] hover:bg-[#825f3c] text-white font-bold text-sm tracking-widest px-8 py-3 rounded-full transition-colors"
          >
            BACK TO LOGIN
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 sm:p-10 shadow-2xl">
        <div className="text-center mb-8">
          <img
            src="/MADAN-White.png"
            alt="Madan Church"
            className="w-12 h-auto mx-auto mb-6"
          />

          <h1 className="text-white text-3xl font-light">
            Reset Password
          </h1>

          <p className="text-gray-400 text-sm mt-3">
            Choose a new password for your account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="new-password"
              className="block text-gray-300 text-sm mb-2"
            >
              New Password
            </label>

            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full bg-white/10 border border-white/10 focus:border-[#a17c56] rounded-full py-3 px-5 text-white placeholder-gray-500 outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-gray-300 text-sm mb-2"
            >
              Confirm New Password
            </label>

            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your new password"
              className="w-full bg-white/10 border border-white/10 focus:border-[#a17c56] rounded-full py-3 px-5 text-white placeholder-gray-500 outline-none transition-colors"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="bg-red-500/10 border border-red-500/20 text-red-300 rounded-xl p-4 text-sm leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#6b4e31] hover:bg-[#825f3c] disabled:opacity-50 text-white font-bold text-sm tracking-widest py-3 rounded-full transition-colors"
          >
            {loading ? "UPDATING..." : "UPDATE PASSWORD"}
          </button>
        </form>

        <div className="text-center mt-7">
          <Link
            href="/login"
            className="text-[#a17c56] hover:text-[#c09a70] text-sm hover:underline"
          >
            Back to Login
          </Link>
        </div>
      </div>
    </main>
  );
}
