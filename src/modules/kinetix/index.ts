import type { ModuleDefinition } from '../../contracts';
import { KinetiXAnalyzer } from './analyzer';
import { TORSO } from './thresholds';

const kinetix: ModuleDefinition = {
  id: 'kinetix',
  name: 'KinetiX',
  description: 'Checks your squat form: back lean, depth and consistency. Not a medical tool.',
  cameraView: 'front45',
  setupTips: [
    'Place the phone at hip height, about 2 to 3 metres away.',
    'Stand at a 45 degree angle to the camera so both legs are visible.',
    'Keep your whole body in frame, head to feet, with good light.',
    'Wear fitted clothing so knees and hips are easy to see.',
  ],
  requiredLandmarks: TORSO, // engine gate; the analyzer checks the legs with LEG_MIN_VISIBILITY
  createAnalyzer: () => new KinetiXAnalyzer(),
};
export default kinetix;
