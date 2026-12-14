import type { ModuleDefinition, ModuleId } from '../contracts';
import gymguard from './gymguard';
import babylift from './babylift';
import carelift from './carelift';
import crutchwise from './crutchwise';
import deskstrain from './deskstrain';
import spinsafe from './spinsafe';

export const modules: Record<ModuleId, ModuleDefinition> = { gymguard, babylift, carelift, crutchwise, deskstrain, spinsafe };
