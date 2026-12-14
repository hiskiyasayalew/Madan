
"use client";

import React, { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setMessage("");
    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);

    try {
      const { error: recoveryError } =
        await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/auth/recovery/callback`,
        });

      if (recoveryError) {
        console.error("Password recovery request failed:", recoveryError);
        setError("Unable to process your request right now. Please try again later.");
        return;
      }

      setMessage(
        "If an account exists with that email address, a password recovery link has been sent. Please check your inbox."
      );
    } catch (err) {
      console.error("Password recovery error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-black flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 sm:p-10 shadow-2xl">
        <div className="text-center mb-8">
          <img
            src="/MADAN-White.png"
            alt="Madan Church"
            className="w-12 h-auto mx-auto mb-6"
          />

          <h1 className="text-white text-3xl font-light tracking-wide">
            Forgot Password?
          </h1>

          <p className="text-gray-400 text-sm mt-3 leading-relaxed">
            Enter the email address associated with your account. We'll send
            you a link to reset your password.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="block text-gray-300 text-sm mb-2"
            >
              Email Address
            </label>

            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your registered email"
              className="w-full bg-white/10 border border-white/10 focus:border-[#a17c56] rounded-full py-3 px-5 text-white placeholder-gray-500 outline-none transition-colors"
            />
          </div>

          {message && (
            <div
              role="status"
              className="bg-green-500/10 border border-green-500/20 text-green-300 rounded-xl p-4 text-sm leading-relaxed"
            >
              {message}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="bg-red-500/10 border border-red-500/20 text-red-300 rounded-xl p-4 text-sm"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#6b4e31] hover:bg-[#825f3c] disabled:opacity-50 text-white font-bold text-sm tracking-widest py-3 rounded-full transition-colors"
          >
            {loading ? "SENDING..." : "SEND RESET LINK"}
          </button>
        </form>

        <div className="text-center mt-7">
          <Link
            href="/"
            className="text-[#a17c56] hover:text-[#c09a70] text-sm hover:underline"
          >
            Back to Login
          </Link>
        </div>
      </div>
    </main>
  );
}
