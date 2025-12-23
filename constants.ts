
import { AccidentRecord } from './types';

export const SAMPLE_DATA: AccidentRecord[] = [
  {
    ID: "A-1",
    Severity: 3,
    Start_Time: "2023-11-01 08:30:00",
    Start_Lat: 34.0522,
    Start_Lng: -118.2437,
    Description: "Multiple vehicles involved, road blocked near downtown LA.",
    Street: "Main St",
    City: "Los Angeles",
    County: "Los Angeles",
    State: "CA",
    Temperature: 72,
    Visibility: 10,
    Weather_Condition: "Clear",
    Traffic_Signal: true,
    Junction: false,
    Crossing: true
  },
  {
    ID: "A-2",
    Severity: 2,
    Start_Time: "2023-11-01 09:15:00",
    Start_Lat: 34.0530,
    Start_Lng: -118.2445,
    Description: "Minor fender bender on side street.",
    Street: "Spring St",
    City: "Los Angeles",
    County: "Los Angeles",
    State: "CA",
    Temperature: 74,
    Visibility: 8,
    Weather_Condition: "Overcast",
    Traffic_Signal: false,
    Junction: true,
    Crossing: false
  },
  {
    ID: "A-3",
    Severity: 4,
    Start_Time: "2023-11-02 17:45:00",
    Start_Lat: 34.0515,
    Start_Lng: -118.2420,
    Description: "Truck jackknifed causing total closure of I-5 northbound.",
    Street: "I-5 N",
    City: "Los Angeles",
    County: "Los Angeles",
    State: "CA",
    Temperature: 65,
    Visibility: 5,
    Weather_Condition: "Rain",
    Traffic_Signal: false,
    Junction: true,
    Crossing: false
  },
  {
    ID: "A-4",
    Severity: 2,
    Start_Time: "2023-11-03 12:00:00",
    Start_Lat: 34.0600,
    Start_Lng: -118.2500,
    Description: "Object on roadway cleared quickly.",
    Street: "Sunset Blvd",
    City: "Los Angeles",
    County: "Los Angeles",
    State: "CA",
    Temperature: 70,
    Visibility: 10,
    Weather_Condition: "Clear",
    Traffic_Signal: true,
    Junction: false,
    Crossing: true
  }
];

export const MAP_CENTER: [number, number] = [34.0522, -118.2437];
