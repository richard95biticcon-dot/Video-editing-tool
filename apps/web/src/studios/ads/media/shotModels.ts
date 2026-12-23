/**
 * Which models make the pictures of the storyboard. Whoever finds a better or a cheaper one chooses it for the work and not for one card: it stays for
 * the next card, and for making all of them at once.
 */
import type { Capability, ModelInfo } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { modelsFor, type MakeRequest } from '../../../ai/generate';
import { useModel } from '../../../kit';

type Chosen = Partial<Record<Capability, string>>;
const useChosen = create<{ models: Chosen }>()(persist((): { models: Chosen } => ({ models: {} }), { name: 'cutroom.shots', version: 1 }));

export const chooseModel = (capability: Capability, modelId: string): void => void useChosen.setState(({ models }) => ({ models: { ...models, [capability]: modelId } }));

/** Null when nothing here can do it. */
export const useShotModel = (capability: Capability): ModelInfo | null => useModel(capability, useChosen((s) => s.models[capability] ?? null));

/** The request as it goes out, with the model that was chosen for this kind of picture. */
export function asChosen(request: MakeRequest): MakeRequest {
  const id = useChosen.getState().models[request.capability];
  return id && modelsFor(request.capability).some((m) => m.id === id && m.available) ? { ...request, modelId: id } : request;
}
