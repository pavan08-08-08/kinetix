import type { ModuleDefinition, ModuleId } from '../contracts';
import kinetix from './kinetix';
import babylift from './babylift';
import carelift from './carelift';
import crutchwise from './crutchwise';
import deskstrain from './deskstrain';
import spinsafe from './spinsafe';
import bicepcurl from './bicepcurl';
import pushup from './pushup';
import shoulderpress from './shoulderpress';
import lunge from './lunge';

export const modules: Record<ModuleId, ModuleDefinition> = { kinetix, babylift, carelift, crutchwise, deskstrain, spinsafe, bicepcurl, pushup, shoulderpress, lunge };
