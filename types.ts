
export interface AccidentRecord {
  ID: string;
  Severity: number;
  Start_Time: string;
  Start_Lat: number;
  Start_Lng: number;
  Description: string;
  Street: string;
  City: string;
  County: string;
  State: string;
  Temperature: number;
  Visibility: number;
  Weather_Condition: string;
  Traffic_Signal: boolean;
  Junction: boolean;
  Crossing: boolean;
  // Dynamic fields from dataset
  Side?: string;
  Humidity?: number;
  Pressure?: number;
  Wind_Speed?: number;
  Amenity?: boolean;
  Bump?: boolean;
  Give_Way?: boolean;
  No_Exit?: boolean;
  Railway?: boolean;
  Station?: boolean;
  Stop?: boolean;
  Traffic_Calming?: boolean;
  Turning_Loop?: boolean;
  Sunrise_Sunset?: string;
}

export interface Hotspot {
  id: string;
  lat: number;
  lng: number;
  count: number;
  radius: number;
}

export interface AnalysisResult {
  accuracy: number;
  featureImportance: { name: string; value: number }[];
  summary: string;
  recommendations: string[];
}

export interface QueryResponse {
  answer: string;
  dataPoints: any[];
}
