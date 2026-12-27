import { transform } from './transform';
import { projection } from './projection';
import { phong } from './phong';
import { texture } from './texture';
import type { LabModule } from '../lab/types';

export const MODULES: LabModule[] = [transform, projection, phong, texture];
