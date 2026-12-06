---
title: How I used local AI to coach myself through a job search
date: 2023-09-03
tags: [bash, tips]
description: Recording interviews, transcribing them locally with whisper.cpp, and asking an AI how I did.
draft: true
---

This summer I was looking for my next role, and I turned my laptop into an interview coach. I recorded my interviews and practice sessions, transcribed them on my own machine, and then asked an AI how I did. This week I start at Braven as Managing Director of Software Engineering.

None of this needed a startup or a subscription. It was a short shell script, an open-source speech model and a handful of prompts I kept in my notes. Here's what I built and what I asked.

## The setup: a 30-line script

The core is one shell script. I give it a recording, and a few minutes later I have a transcript with timestamps. Everything runs on my Mac, so no recording leaves my machine.

It does three things:

1. Makes a folder named after the recording and moves the file into it.
2. Uses ffmpeg to pull out the audio as a 16 kHz WAV file, the format the speech model expects.
3. Runs [whisper.cpp](https://github.com/ggerganov/whisper.cpp) to turn the audio into a subtitle file (`.vtt`), with a timestamp on every line.

whisper.cpp is a fast, local port of OpenAI's Whisper speech model. I downloaded six model sizes, from the tiny `base.en` to `large`, to compare speed against accuracy. The English-only small model was the sweet spot, so that's what the script uses.

To tell who was talking, I use whisper.cpp's `--diarize` flag. It separates speakers by stereo channel: with my mic on one channel and the call audio on the other, the transcript marks which lines are mine. That matters, because the point is to review my own answers, not the interviewer's questions.

## The prompts: before, during and after

The transcripts are only useful because of what I ask about them. I used AI at three points in each loop, and kept every prompt that worked in my notes.

**Before: turn the job description into talking points.** I paste the full job description and ask: "Review this job description and distill it to talking points I should talk about during an interview." For a hiring-manager interview, I ask it to help me prep for the questions they're likely to ask for the role.

**During applications: one reusable template.** Almost every written answer starts the same way:

```text
Tone: Confident, professional, less jargon.
Based on my resume and the job description. Please help me answer the following questions
1. <question from the application>
---
Here is my resume:
<full resume>
---
Job description:
<full job description>
```

Naming the tone up front did more than any other change. Without it I got corporate filler. With it I got something close to how I actually talk.

**After: review the transcript.** This is the part that made the setup worth it. I paste this above each transcript:

```text
Based on this meeting transcription:
1. summarize the meeting. What was it about? Identify who the speakers were (names, pronouns, company, and roles)
2. provide 2-5 highlights, in 5 minute chunks (with timestamps).
3. provide 2-5 highlights of the whole meeting
4. provide action items (if any) or takeaways.
5. provide overall thoughts of the interview.
6. provide overall thoughts of the interviewer.
7. provide overall thoughts on the interviewee (Ali).
8. provide 5-10 things that Ali did well
9. provide 5-10 things that Ali can he improve

Output results in Markdown format, using headings, ordered and unordered lists.
```

The timestamps from whisper.cpp are what make step 2 work: the feedback can point to the exact minute I lost the thread. Asking for thoughts on the interviewer, not just me, turned out to be useful too. It often caught what they cared about that I had missed.

## What worked and what didn't

The transcription pipeline earned its keep. The local language models didn't, at least not yet. I set up llama.cpp and a couple of local chat interfaces in the same few weeks, but the real thinking still happened in ChatGPT.

What worked:

- **Reading my own answers.** Hearing yourself is painful; reading yourself is useful. Filler, missing results and long setups jump off the page.
- **Keeping the recordings local.** Interviews include other people's words. Transcribing on my own machine means the audio never goes to a third party.
- **A fixed prompt template.** Pasting the same resume and tone line every time kept my answers consistent across a dozen applications.

What didn't:

- **Local LLMs.** They're fun to build but slower and weaker than ChatGPT for this kind of feedback. I never got them into the loop.
- **Diarizing by channel.** It only works when each speaker is on their own audio channel. A single mic in a room needs a real diarization model.

The loop is simple: record, transcribe, ask how you did, fix one thing, repeat.

## The script

It needs ffmpeg and a built copy of whisper.cpp; point `WHISPER_CPP_PATH` at yours. Run it from the folder the recording is in, with just the file name.

```bash
#!/usr/bin/env bash
# Convert a video file to audio (wav), then the audio to a transcript (vtt).

VIDEO_FILE=$1

if [ -z "$VIDEO_FILE" ]; then
    echo "Video file name is not provided!"
    exit 1
fi

if [ ! -f "$VIDEO_FILE" ]; then
    echo "Video file does not exist!"
    exit 1
fi

WHISPER_CPP_PATH="$HOME/transcribe/whisper.cpp"

# One folder per recording, named after the file
FOLDER_NAME=${VIDEO_FILE%.*}
mkdir "$FOLDER_NAME"
mv "$VIDEO_FILE" "$FOLDER_NAME"
cd "$FOLDER_NAME" || exit

AUDIO_FILE=${FOLDER_NAME}.wav

# 2 channels, 16 kHz, 16-bit PCM: what whisper.cpp expects
ffmpeg \
    -hide_banner \
    -loglevel panic \
    -i "$VIDEO_FILE" \
    -ac 2 \
    -ar 16000 \
    -c:a pcm_s16le \
    "$AUDIO_FILE"

# --diarize: tell speakers apart by stereo channel
"$WHISPER_CPP_PATH/main" \
    --model "$WHISPER_CPP_PATH/models/ggml-small.en.bin" \
    --language en \
    --output-vtt \
    --print-progress \
    --diarize \
    --file "$AUDIO_FILE"
```
