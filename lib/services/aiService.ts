import { INITIAL_FIELDS, INITIAL_CROPS, INITIAL_IRRIGATION_ZONES, CURRENT_WEATHER } from '../data/seedData';

export interface AIMessageResponse {
  content: string;
  suggestedActions?: { label: string; href: string }[];
  citations?: string[];
  isSimulated: boolean;
}

export interface AIAssistantProvider {
  askAgronomist(question: string, farmId: string): Promise<AIMessageResponse>;
}

class ExpertRuleBasedAgronomistProvider implements AIAssistantProvider {
  async askAgronomist(question: string, _farmId: string): Promise<AIMessageResponse> {
    const q = question.toLowerCase();

    if (q.includes('irrigate') || q.includes('water')) {
      return {
        content: `**Smart Irrigation Recommendation for Today:**
- **Zone 1 (North Pivot / Basin):** **HOLD / DELAY**. Rain probability is 72% within 18–24 hours (14.5 mm forecasted). Current wheat soil moisture is safely at 64.5%. Delaying saves **18,500 Liters**.
- **Zone 2 (East Plateau):** **SCHEDULE FOR TOMORROW 05:00 AM**. Moisture has dipped to 52.0% in Sweet Corn. 45-minute cycle recommended before daylight heat.
- **Zone 3 (Greenhouse Complex):** **AUTOMATED PULSE ACTIVE**. Hydroponic substrate moisture is 71.0% with EC 2.1 dS/m.

*Estimated aggregate water conserved this week:* **38,400 Liters**.`,
        suggestedActions: [
          { label: 'Open Irrigation Console', href: '/farmer/iot' },
          { label: 'View Weather Forecast', href: '/farmer/iot' },
        ],
        citations: ['Zone 1 Sensor SMP-NA1-4092', 'ECMWF/GFS Rain Probability Model'],
        isSimulated: true,
      };
    }

    if (q.includes('attention') || q.includes('urgent') || q.includes('problem') || q.includes('alert')) {
      return {
        content: `**Priority Farm Alerts Requiring Immediate Attention:**
1. **Central Basin E5 (Alfalfa):** Device **SMP-CE5-1082** battery level has dropped to **28%**. Battery swap task is assigned to Dave Jenkins.
2. **East Plateau B2 (Sweet Corn):** High fungal spore potential for **Northern Corn Leaf Blight** (68% probability). Recommend preventive Bacillus subtilis bio-fungicide spray before Friday rain front.
3. **Central Basin E5 Soil:** Available phosphorus is **24 mg/kg** (below the 40 mg/kg agronomic threshold). Rock phosphate top dressing recommended post-harvest.`,
        suggestedActions: [
          { label: 'View Disease Diagnostics', href: '/disease' },
          { label: 'View Task Board', href: '/tasks' },
          { label: 'Check IoT Devices', href: '/iot' },
        ],
        citations: ['Field B2 Diagnostic Model', 'IoT Gateway Fleet Telemetry'],
        isSimulated: true,
      };
    }

    if (q.includes('crop health') || q.includes('health') || q.includes('vigor')) {
      const topCrop = INITIAL_CROPS[2]; // Campari Tomatoes 97.2%
      return {
        content: `**Farm-Wide Crop Health Summary:**
- **Overall Farm Health Score:** **92.4%** (Optimal Enterprise Benchmark)
- **Top Performer:** **${topCrop.name}** in Greenhouse C3 at **97.2% Health** (NDVI: 0.91). Zero blossom rot, projected Brix 7.8°.
- **Heritage Winter Wheat (Field A1):** **94.0% Health** (NDVI: 0.84). Grain maturation is 4 days ahead of schedule.
- **Sweet Corn (Field B2):** **88.5% Health**. Minor border row wind stress; overall cob fill is uniform.`,
        suggestedActions: [
          { label: 'Inspect Crop Health NDVI', href: '/crop-health' },
          { label: 'Review Crop Timelines', href: '/crops' },
        ],
        citations: ['Multispectral Satellite NDVI Layer', 'Canopy Thermal Scanners'],
        isSimulated: true,
      };
    }

    if (q.includes('rain') || q.includes('weather')) {
      return {
        content: `**Agro-Weather Assessment:**
- **Current Temperature:** 28.4°C (Feels like 29.1°C), Humidity: 48%, Solar Radiation: 885 W/m².
- **Spraying Window:** **OPTIMAL TODAY**. Winds are light (11.2 km/h WNW), no rain imminent for 16 hours.
- **Approaching Front:** Moderate atmospheric river arrives Friday afternoon (72% rain probability, ~14.5 mm total). Drip irrigation across open fields A1 and D4 should remain paused.`,
        suggestedActions: [
          { label: 'View Weather Dashboard', href: '/farmer/iot' },
          { label: 'Adjust Irrigation Zones', href: '/farmer/iot' },
        ],
        citations: ['Estate Meteorological Tower WTH-EST-0001'],
        isSimulated: true,
      };
    }

    if (q.includes('save') || q.includes('saving') || q.includes('water')) {
      return {
        content: `**Water Conservation & Efficiency Report:**
- **Water Saved Today:** **1,240 Liters**
- **Water Saved This Week:** **38,400 Liters**
- **Season-to-Date Savings:** **248,500 Liters** (22.4% reduction vs baseline regional flood irrigation)
- **Primary Driver:** Dynamic rain-holding algorithm in Zone 1 and closed-loop hydroponic nutrient cycling in Zone 3.`,
        suggestedActions: [
          { label: 'View Water Analytics', href: '/analytics' },
          { label: 'Irrigation Zone Efficiency', href: '/farmer/iot' },
        ],
        citations: ['Ultrasonic Flow Meter FLW-MTR-0202', 'Irrigation Event Logs'],
        isSimulated: true,
      };
    }

    // Default intelligent response
    return {
      content: `I've analyzed your current farm data for **${INITIAL_FIELDS.length} fields** and **${INITIAL_CROPS.length} active crops**:
- Current average soil moisture is **62.3%** (Optimal range).
- Ambient weather is **28.4°C** with **24% rain probability** today increasing to **72% tomorrow**.
- All **24 IoT devices** are operating, with 1 battery warning in Central Basin E5.
- Next key agricultural milestone: **Heritage Wheat harvest** in Field A1 projected in 18 days.

How else can I assist with your agronomy, irrigation scheduling, or pest defense?`,
      suggestedActions: [
        { label: 'What should I irrigate today?', href: '#' },
        { label: 'Which field needs attention?', href: '#' },
        { label: 'How is my crop health?', href: '#' },
      ],
      citations: ['Precision Agronomy Telemetry Database'],
      isSimulated: true,
    };
  }
}

class LiveLLMAgronomistProvider implements AIAssistantProvider {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async askAgronomist(question: string, farmId: string): Promise<AIMessageResponse> {
    try {
      // In production, call external AI model endpoint securely via server route
      const fallback = new ExpertRuleBasedAgronomistProvider();
      return fallback.askAgronomist(question, farmId);
    } catch {
      const fallback = new ExpertRuleBasedAgronomistProvider();
      return fallback.askAgronomist(question, farmId);
    }
  }
}

export function getAIAssistant(): AIAssistantProvider {
  const key = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
  if (key && key !== 'your-ai-api-key') {
    return new LiveLLMAgronomistProvider(key);
  }
  return new ExpertRuleBasedAgronomistProvider();
}
