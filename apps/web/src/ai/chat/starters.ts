import { allClips, type Project } from '@cutroom/core';
import { activeSequence } from '../../state/project';

export interface Starter {
  label: string;
  /** What is sent, or put in the field when something is still missing. */
  text: string;
  send: boolean;
}

const go = (label: string, text = label): Starter => ({ label, text, send: true });
const begin = (label: string, text: string): Starter => ({ label, text, send: false });

/** What would help right now, given what the project already has. */
export function starters(project: Project): Starter[] {
  const assets = Object.values(project.assets);
  const clips = allClips(activeSequence(project));
  const spoken = clips.some(({ track, clip }) => clip.assetId && project.assets[clip.assetId]?.hasAudio && track.role !== 'music' && track.role !== 'sfx');
  const footage = assets.some((a) => a.kind === 'video' || a.kind === 'image');
  if (project.kind === 'ad') {
    const { product, hooks, scripts } = project.ad;
    if (!product.name) return [begin('Read my product page', 'Read this page and fill in what my product is, who it is for and what proof there is: '), begin('Tell you about my product', 'My product is '), go('What can you do here?')];
    if (!hooks.length) return [go('Find angles and write hooks', 'Suggest five angles for this product and write three hooks for each, every one with a different mechanism.'), go('What proof is missing?', 'Look at the product facts and tell me what proof is missing to make strong ads, and how I could get it.')];
    if (!scripts.length) return [go('Write a script', 'Pick the strongest angle and write a 30 second script for it, with three hooks that could open it.'), go('Which hooks are weakest?', 'Which of my hooks are weakest, and why? Suggest a better version of each.')];
    if (!clips.length) return [go('Build the ad', 'Build the newest script into finished ads, one per hook, in 9:16. Use my own footage and product pictures where they fit, and tell me what is still missing.'), go('Check the claims', 'Check every line of the scripts for claims that could get the ad rejected or that we cannot prove.')];
    return [go('Judge this ad', 'Watch the open ad from start to finish and tell me where people would scroll away and why. Do not change anything yet.'), go('Three more openings', 'Make three more versions of the open ad, each with a different hook and a different first shot.'), go('Tighten it to 15 seconds', 'Make a 15 second version of the open ad as a new sequence. Keep the hook, the strongest proof and the call to action.')];
  }
  if (project.kind === 'clip') {
    const { sourceAssetId, candidates } = project.clip;
    if (!sourceAssetId) return [go('How does this work?', 'How do I turn a long recording into clips here?')];
    if (!candidates.length) return [go('Find the best moments', 'Read the whole recording and suggest the best moments for short clips, strongest first.'), begin('Look for one topic', 'Find every moment where they talk about ')];
    return [go('Build the best three', 'Build the three strongest suggested moments as clips.'), go('Better opening lines', 'For each suggested moment, find a stronger line to open on, or write an on-screen hook.'), go('Judge the open clip', 'Watch the open clip and tell me where people would scroll away and why. Do not change anything yet.')];
  }
  if (!clips.length) return footage ? [go('Make a rough cut', 'Look at my footage and make a rough cut of about 30 seconds that tells a clear story.'), go('What do I have here?', 'Look through my library and tell me what is in it and what I could make from it.')] : [go('What can you do?'), begin('Make a video from an idea', 'Make a 20 second vertical video about ')];
  return [
    ...(spoken ? [go('Take out pauses and filler words', 'Take out the pauses, the filler words and the false starts, and keep it sounding natural.'), go('Add captions', 'Add captions in a style that fits this video.')] : [go('Add music and sound', 'Add fitting background music and a few sound effects on the cuts.')]),
    go('Judge this edit', 'Watch the edit from start to finish and tell me its three weakest moments and what you would do about them. Do not change anything yet.'),
  ];
}
