"""
Dataset Generator for SIPIP Phase I
Generates 60 realistic synthetic complaints set in Nagpur police jurisdictions:
Sitabuldi, Dharampeth, Sadar, Itwari, Lakadganj, Wardha Road, Mahal, Mankapur, Sakkardara, etc.
Includes authentic Hinglish phrasing, natural typos, specific landmarks, and ground truth relation clusters.
"""

import json
import os
import random

COMPLAINTS = [
    # --- CLUSTER 1: Sitabuldi Evening Chain Snatching Duo on Black Pulsar ---
    {
        "id": "cmp-001",
        "complaint_number": "SIP/2026/00001",
        "station": "Sitabuldi (demo)",
        "incident_type": "CHAIN_SNATCHING",
        "location": "Near Bata Showroom, Sitabuldi Main Road, Nagpur",
        "incident_datetime": "2026-10-18T19:40:00",
        "complainant_name": "Sunita Suresh Sharma",
        "complainant_phone": "9823011223",
        "raw_description": "Yesterday evening around 7:40 PM near Bata showroom in Sitabuldi market, I was walking towards Munje Square with my sister. Two boys on a black Bajaj Pulsar without rear number plate came from behind. The pillion rider snatched my 15-gram gold chain (approx value Rs 92,000) and they sped away towards Variety Square. Rider was wearing black helmet and pillion had a maroon scarf covering face.",
        "cluster_id": "cluster-chain-sitabuldi"
    },
    {
        "id": "cmp-002",
        "complaint_number": "SIP/2026/00002",
        "station": "Sitabuldi (demo)",
        "incident_type": "CHAIN_SNATCHING",
        "location": "Variety Square, opp Eternity Mall, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-20T20:15:00",
        "complainant_name": "Rekha Arvind Deshmukh",
        "complainant_phone": "9823044556",
        "raw_description": "While crossing near Variety square signal opposite Eternity Mall at 8:15 PM, two young men riding a black pulsur motorcycle came very close. Pillion rider suddenly pulled my gold mangalsutra of about 18 grams. Due to forceful pull I got scratches on my neck. Motorcycle had no number plate and loud silencer. They turned sharp towards Maharajbagh road.",
        "cluster_id": "cluster-chain-sitabuldi"
    },
    {
        "id": "cmp-003",
        "complaint_number": "SIP/2026/00003",
        "station": "Sitabuldi (demo)",
        "incident_type": "CHAIN_SNATCHING",
        "location": "Munje Square, near Metro Station pillar 42, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-21T19:10:00",
        "complainant_name": "Kavita Rajesh Patil",
        "complainant_phone": "9823077889",
        "raw_description": "Munje square metro station ke paas chalte waqt do ladke black colour pulsar bike pe peeche se aaye. Gale se 12 gram ki sone ki chain chheen kar tezi se bhaag gaye. Ek ne black helmet pehna tha aur dusre ne red cap lagayi thi. Time lagbhag 7:10 pm tha.",
        "cluster_id": "cluster-chain-sitabuldi"
    },
    {
        "id": "cmp-004",
        "complaint_number": "SIP/2026/00004",
        "station": "Sitabuldi (demo)",
        "incident_type": "CHAIN_SNATCHING",
        "location": "Temple Bazaar Road, behind Sitabuldi Police Station, Nagpur",
        "incident_datetime": "2026-10-22T20:00:00",
        "complainant_name": "Meena Pramod Joshi",
        "complainant_phone": "9823099001",
        "raw_description": "Temple bazaar road Sitabuldi me raat 8 baje market se sabzi leke ghar ja rahi thi. Piche se black pulsar bike aayi do ladke the. Gale me hath daal kar gold chain jhapat li aur tezi se Variety square ki taraf bhag gaye. Bike ki number plate mod kar chupa rakhi thi.",
        "cluster_id": "cluster-chain-sitabuldi"
    },
    {
        "id": "cmp-005",
        "complaint_number": "SIP/2026/00005",
        "station": "Sitabuldi (demo)",
        "incident_type": "CHAIN_SNATCHING",
        "location": "Near Mor Bhavan Bus Stand exit, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-23T19:55:00",
        "complainant_name": "Alka Vinod Kulkarni",
        "complainant_phone": "9823012345",
        "raw_description": "Exiting Mor Bhavan bus stop towards Sitabuldi main road at 7:55 PM. Two individuals on a dark black Pulsar bike snatched my gold necklace weighing 14 grams. Pillion rider wore a dark jacket. Vehicle sped away against traffic towards Jhansi Rani Square.",
        "cluster_id": "cluster-chain-sitabuldi"
    },

    # --- CLUSTER 2: Dharampeth / Ramdaspeth Residential House Burglary ---
    {
        "id": "cmp-006",
        "complaint_number": "SIP/2026/00006",
        "station": "Dharampeth (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Flat 202, Shanti Heights, Shivaji Nagar, Dharampeth, Nagpur",
        "incident_datetime": "2026-10-15T03:30:00",
        "complainant_name": "Dr. Hemant Madhav Gokhale",
        "complainant_phone": "9422011122",
        "raw_description": "We were away in Pune for Diwali vacations from 13th to 16th Oct. On returning yesterday morning, we found main safety door latch broken with a crowbar. Bedroom Godrej almirah was ransacked. 65 grams of gold ornaments and Rs 1,40,000 cash stolen. Society security guard claims he saw nothing suspicious between 2 AM and 4 AM.",
        "cluster_id": "cluster-burglary-west"
    },
    {
        "id": "cmp-007",
        "complaint_number": "SIP/2026/00007",
        "station": "Dharampeth (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Plot 45, Canal Road, Ramdaspeth, Nagpur",
        "incident_datetime": "2026-10-17T02:45:00",
        "complainant_name": "Shubhangi Nitin Gadkari",
        "complainant_phone": "9422033344",
        "raw_description": "Burglary at our independent bungalow on Canal Road, Ramdaspeth. Family had gone to ancestral village for weekend. Thieves bent ground floor kitchen window iron grill, entered inside and used lever to break open master bedroom safe. Stolen: 4 gold bangles, 2 gold rings and Rs 85,000 cash.",
        "cluster_id": "cluster-burglary-west"
    },
    {
        "id": "cmp-008",
        "complaint_number": "SIP/2026/00008",
        "station": "Dharampeth (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Flat 101, Anand Vihar Apartments, Laxmi Nagar near Dharampeth, Nagpur",
        "incident_datetime": "2026-10-19T04:00:00",
        "complainant_name": "Anil Wamanrao Kale",
        "complainant_phone": "9422055566",
        "raw_description": "Ghar ka main lock tod kar chori hui hai. Hum shadi me Mumbai gaye the. Padosi ne subah phone karke bataya ki darwaza khula hai. Almirah todkar 50 gram sona aur silver coins gayab hain. Lock cutting tool ke nishan mile hain door frame pe.",
        "cluster_id": "cluster-burglary-west"
    },
    {
        "id": "cmp-009",
        "complaint_number": "SIP/2026/00009",
        "station": "Dharampeth (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Near Batukbhai Sons Jewellers lane, Dharampeth Extension, Nagpur",
        "incident_datetime": "2026-10-22T03:15:00",
        "complainant_name": "Prakash Bhalchandra Date",
        "complainant_phone": "9422077788",
        "raw_description": "Break-in at our duplex house behind West High Court road. Entry through balcony sliding glass door by forcing latch. Bedroom cupboards opened, cash of Rs 60,000 and gold necklace taken. Tool marks match heavy iron crowbar.",
        "cluster_id": "cluster-burglary-west"
    },

    # --- CLUSTER 3: City Transit / Bus Stand Mobile Pickpocket Gang ---
    {
        "id": "cmp-010",
        "complaint_number": "SIP/2026/00010",
        "station": "Sitabuldi (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Sitabuldi Main Bus Stop, Platform 3, Nagpur",
        "incident_datetime": "2026-10-19T17:30:00",
        "complainant_name": "Aditya Santosh Verma",
        "complainant_phone": "9766012345",
        "raw_description": "Boarding Hingna route StarBus around 5:30 PM in heavy rush. Suddenly group of 3 men pushed from behind. When I entered bus and sat down, my OnePlus 11R phone was missing from right front jeans pocket. SIM was switched off within 5 minutes. IMEI 864501058291044.",
        "cluster_id": "cluster-mobile-starbus"
    },
    {
        "id": "cmp-011",
        "complaint_number": "SIP/2026/00011",
        "station": "Sitabuldi (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Mor Bhavan Bus Terminus, Bus Gate 2, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-21T18:15:00",
        "complainant_name": "Pooja Rameshwar Tiwari",
        "complainant_phone": "9766023456",
        "raw_description": "Bus me chadte waqt Mor Bhavan stand par kisi ne pocket maar liya. Mera Samsung Galaxy A54 phone pocket me tha. Ek ladka janbujhkar aage ruk gaya aur piche wale ne dhakka diya. Uss bheed me phone gayab kar diya. Turant call lagaya toh switch off aaya.",
        "cluster_id": "cluster-mobile-starbus"
    },
    {
        "id": "cmp-012",
        "complaint_number": "SIP/2026/00012",
        "station": "Sitabuldi (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Jhansi Rani Square City Bus Stop, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-22T17:45:00",
        "complainant_name": "Gaurav Dilip Mendhe",
        "complainant_phone": "9766034567",
        "raw_description": "Standing at Jhansi Rani square bus queue at 5:45 PM. While getting onto Wadi bus, a man wearing blue striped shirt created artificial rush and stepped on my foot. Reached into pocket a minute later, my iPhone 13 (Midnight Black, 128GB) was stolen.",
        "cluster_id": "cluster-mobile-starbus"
    },
    {
        "id": "cmp-013",
        "complaint_number": "SIP/2026/00013",
        "station": "Sitabuldi (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Sitabuldi Interchange Metro Gate 1 bus shelter, Nagpur",
        "incident_datetime": "2026-10-23T18:40:00",
        "complainant_name": "Neha Chandrashekhar Bawane",
        "complainant_phone": "9766045678",
        "raw_description": "Mobile stolen from handbag side zip while boarding feeder bus at Sitabuldi metro gate. Handbag was open and Realme 11 Pro smartphone missing. Multiple passengers reported suspicious boys creating pushing near bus door.",
        "cluster_id": "cluster-mobile-starbus"
    },
    {
        "id": "cmp-014",
        "complaint_number": "SIP/2026/00014",
        "station": "Sadar (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Reserve Bank Square Bus Stop, Kingsway / Sadar, Nagpur",
        "incident_datetime": "2026-10-24T18:00:00",
        "complainant_name": "Mohammad Rizwan Ansari",
        "complainant_phone": "9766056789",
        "raw_description": "RBI square bus stop pe shaam 6 baje bheed me Vivo V29 phone pocketmaar ne nikal liya. Dhakka-mukki karke do ladke bus me se utar kar bhag gaye.",
        "cluster_id": "cluster-mobile-starbus"
    },

    # --- CLUSTER 4: Mahavitaran Electricity Bill APK Cyber Fraud ---
    {
        "id": "cmp-015",
        "complaint_number": "SIP/2026/00015",
        "station": "Sadar (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Mount Road, Sadar, Nagpur",
        "incident_datetime": "2026-10-18T14:20:00",
        "complainant_name": "Vijay Shankar Agrawal",
        "complainant_phone": "9890011223",
        "raw_description": "Received SMS at 2:00 PM: 'Dear consumer, your electricity power will be disconnected tonight 9:30 PM from Nagpur office because previous month bill not updated. Immediately contact power officer on 8765412390'. I panicked and called. Officer told me to install Mahavitaran_Quick_Update.apk from link. When installed, screen froze and Rs 78,000 was debited in two transactions from my PNB account.",
        "cluster_id": "cluster-cyber-electricity"
    },
    {
        "id": "cmp-016",
        "complaint_number": "SIP/2026/00016",
        "station": "Dharampeth (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Gokulpeth Market area, Dharampeth, Nagpur",
        "incident_datetime": "2026-10-19T16:10:00",
        "complainant_name": "Sunil Kashinath Thakre",
        "complainant_phone": "9890022334",
        "raw_description": "Bijli bill update karne ke naam par 52,000 rupaye ka online fraud hua. WhatsApp par message aaya tha MSEDCL officer ban kar. Ek apk app download karwaya phone me aur bola 10 rupaye ka test recharge karo. Jaise hi OTP dala SBI bank account se 52,000 kat gaye.",
        "cluster_id": "cluster-cyber-electricity"
    },
    {
        "id": "cmp-017",
        "complaint_number": "SIP/2026/00017",
        "station": "Sadar (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Byramji Town, Sadar, Nagpur",
        "incident_datetime": "2026-10-21T11:45:00",
        "complainant_name": "Parveen Bano Sheikh",
        "complainant_phone": "9890033445",
        "raw_description": "Defrauded of Rs 1,15,000 through fake electricity disconnection warning. The scammer made me install AnyDesk / QuickPay APK pretending to update consumer meter number. Unauthorized fund transfer to an ICICI account in Kolkata occurred within 2 minutes.",
        "cluster_id": "cluster-cyber-electricity"
    },
    {
        "id": "cmp-018",
        "complaint_number": "SIP/2026/00018",
        "station": "Lakadganj (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Central Avenue, near Telephone Exchange Square, Lakadganj, Nagpur",
        "incident_datetime": "2026-10-22T13:30:00",
        "complainant_name": "Govind Narayandas Sarda",
        "complainant_phone": "9890044556",
        "raw_description": "MSEDCL bill unpaid message came on mobile. Called helpline number 7890123456 given in message. Caller asked to share screen through an APK file MahavitaranPay.apk. Rs 94,500 transferred to unknown UPI ID razorpay.nodal@axisbank.",
        "cluster_id": "cluster-cyber-electricity"
    },
    {
        "id": "cmp-019",
        "complaint_number": "SIP/2026/00019",
        "station": "Wardha Road (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Somalwada, Wardha Road, Nagpur",
        "incident_datetime": "2026-10-24T15:00:00",
        "complainant_name": "Ramesh Eknathrao Ingle",
        "complainant_phone": "9890055667",
        "raw_description": "Electricity power disconnection scam. Message said bill pending. Made payment of Rs 10 on their APK link. Bank of Baroda account debited for Rs 65,000 in 3 quick UPI transactions.",
        "cluster_id": "cluster-cyber-electricity"
    },

    # --- CLUSTER 5: Hospital / Market Two-Wheeler Theft (Master Key Gang) ---
    {
        "id": "cmp-020",
        "complaint_number": "SIP/2026/00020",
        "station": "Lakadganj (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Mayo Hospital (IGGMC) Two-Wheeler Parking, Lakadganj, Nagpur",
        "incident_datetime": "2026-10-18T13:30:00",
        "complainant_name": "Nilesh Babanrao Raut",
        "complainant_phone": "9850011122",
        "raw_description": "I parked my Hero Splendor Plus (Black with silver stripes, Reg No MH-31-DF-4892) at Mayo Hospital general OPD parking at 11:30 AM while visiting patient. When I returned at 1:30 PM, the bike was gone. Handle was locked. Parking attendant says no slip was issued.",
        "cluster_id": "cluster-bike-parking"
    },
    {
        "id": "cmp-021",
        "complaint_number": "SIP/2026/00021",
        "station": "Lakadganj (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Near Mayo Hospital Gate 3, Hansapuri, Lakadganj, Nagpur",
        "incident_datetime": "2026-10-20T14:00:00",
        "complainant_name": "Devendra Pandurang Meshram",
        "complainant_phone": "9850022233",
        "raw_description": "Hero Splendor bike chori ho gayi Mayo hospital ke gate ke samne se. Number MH 31 EK 7109. Handle lock lagaya tha. 12 baje lagayi thi aur 2 baje dekha toh gayab thi. Master key se khol kar le gaye lagta hai.",
        "cluster_id": "cluster-bike-parking"
    },
    {
        "id": "cmp-022",
        "complaint_number": "SIP/2026/00022",
        "station": "Itwari (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Cotton Market Pay and Park, near Railway Station south, Nagpur",
        "incident_datetime": "2026-10-21T12:45:00",
        "complainant_name": "Bhaskar Janardhan Tijare",
        "complainant_phone": "9850033344",
        "raw_description": "Stolen vehicle report: Hero HF Deluxe two wheeler, Registration MH-40-AQ-3341, Red color. Parked at Cotton Market vegetable mandi parking at 11:00 AM. Stolen by tampering ignition handle lock by unknown thieves before 12:45 PM.",
        "cluster_id": "cluster-bike-parking"
    },
    {
        "id": "cmp-023",
        "complaint_number": "SIP/2026/00023",
        "station": "Lakadganj (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Daga Memorial Hospital Parking, Gandhibagh / Lakadganj, Nagpur",
        "incident_datetime": "2026-10-22T15:15:00",
        "complainant_name": "Santosh Vitthalrao Charde",
        "complainant_phone": "9850044455",
        "raw_description": "Hospital parking se Honda Activa 6G grey colour chori ho gayi. Reg No MH-31-FA-9921. Wife ke checkup ke liye Daga hospital gaya tha. Ek ghante ke andar gadi chori ho gayi.",
        "cluster_id": "cluster-bike-parking"
    },
    {
        "id": "cmp-024",
        "complaint_number": "SIP/2026/00024",
        "station": "Itwari (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Subhash Road parking, opp Itwari Post Office, Nagpur",
        "incident_datetime": "2026-10-23T14:30:00",
        "complainant_name": "Rajendra Shrikrishna Mundada",
        "complainant_phone": "9850055566",
        "raw_description": "Hero Splendor bike MH-31-CR-1188 stolen from Subhash road commercial parking. Lock was locked properly. Cctv footage from nearby shop shows a young man with duplicate key driving away in 30 seconds.",
        "cluster_id": "cluster-bike-parking"
    },

    # --- CLUSTER 6: Itwari Wholesale Market Shutter Lock Cutting ---
    {
        "id": "cmp-025",
        "complaint_number": "SIP/2026/00025",
        "station": "Itwari (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Kirana Oli, Main Wholesale Grain Market, Itwari, Nagpur",
        "incident_datetime": "2026-10-16T03:45:00",
        "complainant_name": "Purushottam Jagdishlal Khandelwal",
        "complainant_phone": "9370011223",
        "raw_description": "Theft at our wholesale grocery shop M/s Khandelwal Traders. Between 2:30 AM and 4:00 AM, central floor shutter lock and right side padlock were cut with a hydraulic bolt cutter. Cash of Rs 2,10,000 kept in wooden galla counter stolen. Dry fruit boxes worth Rs 50,000 also loaded and taken.",
        "cluster_id": "cluster-itwari-shutter"
    },
    {
        "id": "cmp-026",
        "complaint_number": "SIP/2026/00026",
        "station": "Itwari (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Sarafa Bazaar, Cloth Market Lane, Itwari, Nagpur",
        "incident_datetime": "2026-10-18T04:15:00",
        "complainant_name": "Mahesh Champalal Jain",
        "complainant_phone": "9370022334",
        "raw_description": "Dukan ka shutter lock tod kar chori. Cloth market Itwari me M/s Mahavir Textiles ka center padlock cutter se kaat diya gaya raat ko. Galla todkar cash 1,45,000 rupaye le gaye. CCTV wire cut kar diya tha dukan ke bahar ka.",
        "cluster_id": "cluster-itwari-shutter"
    },
    {
        "id": "cmp-027",
        "complaint_number": "SIP/2026/00027",
        "station": "Itwari (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Mirchi Bazaar, Shahid Chowk, Itwari, Nagpur",
        "incident_datetime": "2026-10-21T03:30:00",
        "complainant_name": "Omprakash Bansilal Rathi",
        "complainant_phone": "9370033445",
        "raw_description": "Wholesale spices godown shutter lock cut using heavy cutter tool in the early morning around 3:30 AM. Cash Rs 85,000 stolen from desk drawer. Night chowkidar was threatened by 4 masked men who arrived in a white tempo.",
        "cluster_id": "cluster-itwari-shutter"
    },
    {
        "id": "cmp-028",
        "complaint_number": "SIP/2026/00028",
        "station": "Itwari (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Bhandara Road, near Gandhi Statue, Itwari, Nagpur",
        "incident_datetime": "2026-10-23T04:00:00",
        "complainant_name": "Dinesh Chhotelal Agrawal",
        "complainant_phone": "9370044556",
        "raw_description": "Hardware wholesale store shutter tampered and bottom lock cut with mechanical shear. Stolen cash Rs 1,20,000 and power tools inventory. Gang arrived in small commercial van between 3:30 and 4:15 AM.",
        "cluster_id": "cluster-itwari-shutter"
    },

    # --- CLUSTER 7: Wardha Road / Manish Nagar ATM Shoulder Surfing & Card Swap ---
    {
        "id": "cmp-029",
        "complaint_number": "SIP/2026/00029",
        "station": "Wardha Road (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "SBI ATM Kiosk, Manish Nagar T-Point, Wardha Road, Nagpur",
        "incident_datetime": "2026-10-17T11:00:00",
        "complainant_name": "Prabhakar Narayan Deshpande (Age 68)",
        "complainant_phone": "9822011223",
        "raw_description": "I went to SBI ATM Manish Nagar at 11:00 AM to withdraw pension. Machine showed error. A polite well-dressed young man standing behind offered help, asked me to re-enter PIN while he watched, and swiftly swapped my ATM card with an identical expired card. Within 15 minutes Rs 40,000 withdrawn from another ATM in Somalwada.",
        "cluster_id": "cluster-atm-swap"
    },
    {
        "id": "cmp-030",
        "complaint_number": "SIP/2026/00030",
        "station": "Wardha Road (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "HDFC ATM, near Chhatrapati Square, Wardha Road, Nagpur",
        "incident_datetime": "2026-10-19T10:30:00",
        "complainant_name": "Shantabai Vishwanath Vaidya (Age 71)",
        "complainant_phone": "9822022334",
        "raw_description": "ATM card badal kar paise nikaale. Chhatrapati square ATM me paise nikalte waqt ek ladke ne madad karne ka natak kiya. PIN dekh liya aur mera Bank of Maharashtra card badal kar dusra card pakda diya. Baad me message aaya ki 35,000 rupaye nikal gaye.",
        "cluster_id": "cluster-atm-swap"
    },
    {
        "id": "cmp-031",
        "complaint_number": "SIP/2026/00031",
        "station": "Wardha Road (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Bank of Baroda ATM, Ujjwal Nagar, Wardha Road, Nagpur",
        "incident_datetime": "2026-10-22T11:20:00",
        "complainant_name": "Dattatraya Shridhar Paturkar (Age 74)",
        "complainant_phone": "9822033445",
        "raw_description": "Elderly citizen fraud at BoB ATM Ujjwal Nagar. Suspicious youth inside kiosk saw my PIN number during transaction failure. Deceitfully handed me a duplicate card while retaining mine. Rs 50,000 looted in two back to back ATM transactions at Khamla.",
        "cluster_id": "cluster-atm-swap"
    },
    {
        "id": "cmp-032",
        "complaint_number": "SIP/2026/00032",
        "station": "Wardha Road (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Canara Bank ATM, Pratap Nagar Square near Wardha Road, Nagpur",
        "incident_datetime": "2026-10-24T10:45:00",
        "complainant_name": "Kamlabai Ramchandra Bobde (Age 69)",
        "complainant_phone": "9822044556",
        "raw_description": "ATM help ke bahane card chori aur paise debit. Pratap nagar ATM kiosk me do ladke the. Ek ne baat me lagaya aur dusre ne card swap kar liya. 30,000 rupaye Manish nagar ATM se nikaal liye.",
        "cluster_id": "cluster-atm-swap"
    },

    # --- CLUSTER 8: Besa / Beltarodi Jogger Phone Snatching ---
    {
        "id": "cmp-033",
        "complaint_number": "SIP/2026/00033",
        "station": "Wardha Road (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Besa-Pipla Road, near Radha Krishna Mandir, Nagpur",
        "incident_datetime": "2026-10-18T06:15:00",
        "complainant_name": "Abhishek Sanjay Joshi",
        "complainant_phone": "9860011223",
        "raw_description": "Morning jogging on Besa-Pipla road at 6:15 AM while holding phone in hand. A grey Honda Activa scooter came from behind. Rider wearing grey hoodie snatched my Samsung Galaxy S21 FE and zoomed away towards Ghogli road.",
        "cluster_id": "cluster-jogger-snatch"
    },
    {
        "id": "cmp-034",
        "complaint_number": "SIP/2026/00034",
        "station": "Wardha Road (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Manish Nagar railway crossing open road, Besa link, Nagpur",
        "incident_datetime": "2026-10-20T06:30:00",
        "complainant_name": "Kunal Gajanan Sahare",
        "complainant_phone": "9860022334",
        "raw_description": "Subah walk karte waqt Activa scooter wale ne hath se mobile chheen liya. Grey colour scooter thi bina number ki. Phone Vivo T2x 5G tha. Scooter rider ne helmet nahi par grey jacket pehna tha.",
        "cluster_id": "cluster-jogger-snatch"
    },
    {
        "id": "cmp-035",
        "complaint_number": "SIP/2026/00035",
        "station": "Wardha Road (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Near Podar International School road, Besa, Nagpur",
        "incident_datetime": "2026-10-23T06:20:00",
        "complainant_name": "Pawan Rameshwar Bhute",
        "complainant_phone": "9860033445",
        "raw_description": "During morning run near Podar school Besa road, rider on grey Activa scooter without number plate snatched my OnePlus Nord CE3 phone from hand and fled towards Beltarodi bypass.",
        "cluster_id": "cluster-jogger-snatch"
    },

    # --- SINGLETONS / UNRELATED COMPLAINTS (cmp-036 to cmp-060) ---
    {
        "id": "cmp-036",
        "complaint_number": "SIP/2026/00036",
        "station": "Sadar (demo)",
        "incident_type": "ASSAULT",
        "location": "Residency Road, outside Haldiram, Sadar, Nagpur",
        "incident_datetime": "2026-10-15T21:30:00",
        "complainant_name": "Tariq Anwar Siddiqui",
        "complainant_phone": "9881011223",
        "raw_description": "Road rage quarrel regarding car overtaking near Haldiram Sadar. Driver of white Scorpio MH-40-B-1111 got down with wooden club, abused me verbally and hit my car windshield causing crack.",
        "cluster_id": None
    },
    {
        "id": "cmp-037",
        "complaint_number": "SIP/2026/00037",
        "station": "Dharampeth (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "WHC Road, Dharampeth, Nagpur",
        "incident_datetime": "2026-10-16T12:00:00",
        "complainant_name": "Siddharth Vivek Deshpande",
        "complainant_phone": "9881022334",
        "raw_description": "OLX furniture selling scam. Buyer posing as Army officer sent fake QR code on WhatsApp stating 'Scan to receive advance token Rs 5,000'. Instead of credit, Rs 15,000 deducted from my GooglePay.",
        "cluster_id": None
    },
    {
        "id": "cmp-038",
        "complaint_number": "SIP/2026/00038",
        "station": "Lakadganj (demo)",
        "incident_type": "ASSAULT",
        "location": "Near Marwadi Chowk, Lakadganj, Nagpur",
        "incident_datetime": "2026-10-17T22:15:00",
        "complainant_name": "Manish Kedarnath Gupta",
        "complainant_phone": "9881033445",
        "raw_description": "Neighbor dispute regarding timber loading truck blocking house entrance. Accused Vijay and his son assaulted me with iron rod and threatened to burn my shop. Got 3 stitches on forehead.",
        "cluster_id": None
    },
    {
        "id": "cmp-039",
        "complaint_number": "SIP/2026/00039",
        "station": "Sitabuldi (demo)",
        "incident_type": "OTHER",
        "location": "Maharajbagh Zoo entrance parking, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-17T15:45:00",
        "complainant_name": "Swati Prashant Wankhede",
        "complainant_phone": "9881044556",
        "raw_description": "Lost original graduation degree certificate folder and passport while returning from Maharajbagh zoo garden. Searched entire park. Requesting police lost document certificate for university duplicate application.",
        "cluster_id": None
    },
    {
        "id": "cmp-040",
        "complaint_number": "SIP/2026/00040",
        "station": "Sadar (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Mangalwari Bazaar open ground, Sadar, Nagpur",
        "incident_datetime": "2026-10-18T18:00:00",
        "complainant_name": "Mukesh Shriram Pal",
        "complainant_phone": "9881055667",
        "raw_description": "Stolen bicycle: Hero Sprint Pro 21-gear cycle (Matte blue color). Kept outside grocery shop with wire lock at Mangalwari bazaar. Lock was snipped off with wire cutter.",
        "cluster_id": None
    },
    {
        "id": "cmp-041",
        "complaint_number": "SIP/2026/00041",
        "station": "Itwari (demo)",
        "incident_type": "OTHER",
        "location": "Near Telipura, Itwari, Nagpur",
        "incident_datetime": "2026-10-19T14:00:00",
        "complainant_name": "Chandrakant Narayanrao Mohite",
        "complainant_phone": "9881066778",
        "raw_description": "Commercial fraud by cloth merchant: Paid Rs 2,50,000 advance by cheque for 50 saree bundles. Supplier has locked godown and switched off mobile phones for 10 days.",
        "cluster_id": None
    },
    {
        "id": "cmp-042",
        "complaint_number": "SIP/2026/00042",
        "station": "Sitabuldi (demo)",
        "incident_type": "ASSAULT",
        "location": "Platform 1 foot-overbridge, Nagpur Railway Station West, Sitabuldi",
        "incident_datetime": "2026-10-19T23:10:00",
        "complainant_name": "Deepak Mohanlal Sahu",
        "complainant_phone": "9881077889",
        "raw_description": "Fight with auto rickshaw drivers outside railway station over meter fare. Two drivers verbally abused and pushed me down the stairs when I refused to pay excess fare of Rs 300.",
        "cluster_id": None
    },
    {
        "id": "cmp-043",
        "complaint_number": "SIP/2026/00043",
        "station": "Dharampeth (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Hill Road, Ramnagar near Dharampeth, Nagpur",
        "incident_datetime": "2026-10-20T11:00:00",
        "complainant_name": "Archana Shrikant Khare",
        "complainant_phone": "9881088990",
        "raw_description": "Part-time YouTube video liking job scam on Telegram. Initially credited Rs 250 for liking videos. Then induced to invest in crypto trading portal for 30% daily returns. Lost Rs 1,80,000 before group admin blocked me.",
        "cluster_id": None
    },
    {
        "id": "cmp-044",
        "complaint_number": "SIP/2026/00044",
        "station": "Lakadganj (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Shastri Nagar, near Garoba Maidan, Lakadganj, Nagpur",
        "incident_datetime": "2026-10-20T15:30:00",
        "complainant_name": "Leelabai Vitthalrao Kadu",
        "complainant_phone": "9881099001",
        "raw_description": "Daytime theft in ground floor single room tenement while went to temple for 1 hour. Domestic servant suspected as window hook was undone from inside. Copper water dispenser and Rs 8,000 cash stolen.",
        "cluster_id": None
    },
    {
        "id": "cmp-045",
        "complaint_number": "SIP/2026/00045",
        "station": "Wardha Road (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Near Hotel Pride parking, Wardha Road, Nagpur",
        "incident_datetime": "2026-10-21T21:00:00",
        "complainant_name": "Sameer Narendra Bansod",
        "complainant_phone": "9871011223",
        "raw_description": "Royal Enfield Classic 350 (Stealth Black, MH-31-EZ-7700) stolen from service lane outside restaurant. Disc lock was installed. Security guard saw a pickup truck reversing nearby around 9 PM.",
        "cluster_id": None
    },
    {
        "id": "cmp-046",
        "complaint_number": "SIP/2026/00046",
        "station": "Sadar (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Poonam Chambers mall lobby, Chhindwara Road, Sadar, Nagpur",
        "incident_datetime": "2026-10-21T19:30:00",
        "complainant_name": "Rohan Sanjay Kulkarni",
        "complainant_phone": "9871022334",
        "raw_description": "Left Samsung Galaxy Tab S8 on coffee table in cafeteria for 3 minutes to collect food order. When returned, tablet was stolen. Cafeteria staff claims camera was under maintenance.",
        "cluster_id": None
    },
    {
        "id": "cmp-047",
        "complaint_number": "SIP/2026/00047",
        "station": "Itwari (demo)",
        "incident_type": "ASSAULT",
        "location": "Near Teen Nal Chowk, Itwari, Nagpur",
        "incident_datetime": "2026-10-22T17:00:00",
        "complainant_name": "Irfan Ahmad Khan",
        "complainant_phone": "9871033445",
        "raw_description": "Two stall owners fought over space on footpath. Accused threw boiling tea water causing burns on my left arm and broke my tea stall glasses.",
        "cluster_id": None
    },
    {
        "id": "cmp-048",
        "complaint_number": "SIP/2026/00048",
        "station": "Dharampeth (demo)",
        "incident_type": "OTHER",
        "location": "Traffic Park, Children Garden, Dharampeth, Nagpur",
        "incident_datetime": "2026-10-22T18:30:00",
        "complainant_name": "Vaishali Anant Deo",
        "complainant_phone": "9871044556",
        "raw_description": "Lost purse containing Aadhar card, PAN card, driving licence and Rs 3,200 cash while sitting near garden fountain. Reporting for record and duplicate document issuance.",
        "cluster_id": None
    },
    {
        "id": "cmp-049",
        "complaint_number": "SIP/2026/00049",
        "station": "Sitabuldi (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Near Yashwant Stadium, Dhantoli / Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-23T12:15:00",
        "complainant_name": "Abhay Vasantrao Patil",
        "complainant_phone": "9871055667",
        "raw_description": "Fake credit card reward points redemption link sent via SMS pretending to be HDFC Bank. Clicked link and entered card details. Rs 42,000 debited for international gift voucher purchase on Amazon US.",
        "cluster_id": None
    },
    {
        "id": "cmp-050",
        "complaint_number": "SIP/2026/00050",
        "station": "Lakadganj (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Pardi Naka, Bhandara Road, Lakadganj jurisdiction, Nagpur",
        "incident_datetime": "2026-10-23T23:45:00",
        "complainant_name": "Kishor Gulabrao Dhote",
        "complainant_phone": "9871066778",
        "raw_description": "Piaggio Ape auto goods carrier (MH-31-CA-5512) parked outside godown overnight was stolen. Battery was also disconnected. CCTV at petrol pump shows vehicle driven towards Kuhi.",
        "cluster_id": None
    },
    {
        "id": "cmp-051",
        "complaint_number": "SIP/2026/00051",
        "station": "Sadar (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Chaoni, Katol Road junction, Sadar, Nagpur",
        "incident_datetime": "2026-10-24T02:00:00",
        "complainant_name": "Lt. Col. Pradeep Kumar Nair (Retd)",
        "complainant_phone": "9871077889",
        "raw_description": "Attempted burglary at our residence in Chaoni. Thief jumped over boundary wall, attempted to break front door lock with screwdriver. Dog started barking loudly and security guard blew whistle, so intruder fled empty handed.",
        "cluster_id": None
    },
    {
        "id": "cmp-052",
        "complaint_number": "SIP/2026/00052",
        "station": "Wardha Road (demo)",
        "incident_type": "ASSAULT",
        "location": "Near Sai Mandir, Wardha Road, Nagpur",
        "incident_datetime": "2026-10-24T20:30:00",
        "complainant_name": "Tanmay Sunil Dongre",
        "complainant_phone": "9871088990",
        "raw_description": "Physical assault outside Sai Mandir prasad counter. Two drunk men picked an argument over queue line, slapped me and tore my shirt. Complainant sustained swelling on right cheek.",
        "cluster_id": None
    },
    {
        "id": "cmp-053",
        "complaint_number": "SIP/2026/00053",
        "station": "Itwari (demo)",
        "incident_type": "MOBILE_THEFT",
        "location": "Golbazaar vegetable market, Itwari, Nagpur",
        "incident_datetime": "2026-10-24T09:30:00",
        "complainant_name": "Suresh Namdeorao Zade",
        "complainant_phone": "9871099001",
        "raw_description": "Sabzi khareedte waqt Golbazaar me pocketmaar ne kurta ke jeb se Redmi Note 12 phone chori kar liya. Bheed bahut zyada thi subah 9:30 baje.",
        "cluster_id": None
    },
    {
        "id": "cmp-054",
        "complaint_number": "SIP/2026/00054",
        "station": "Dharampeth (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Outside Traffic Children Park gate, Dharampeth, Nagpur",
        "incident_datetime": "2026-10-24T19:00:00",
        "complainant_name": "Amol Mukund Joshi",
        "complainant_phone": "9834011223",
        "raw_description": "TVS Jupiter scooter (White, MH-31-BS-2299) parked outside park between 6 PM and 7 PM. Handle lock broken and vehicle driven away.",
        "cluster_id": None
    },
    {
        "id": "cmp-055",
        "complaint_number": "SIP/2026/00055",
        "station": "Sitabuldi (demo)",
        "incident_type": "OTHER",
        "location": "Glocal Square Mall, Sitabuldi, Nagpur",
        "incident_datetime": "2026-10-24T16:30:00",
        "complainant_name": "Ruchika Sandeep Mathur",
        "complainant_phone": "9834022334",
        "raw_description": "Shoplifting incident reported by store manager of Westside: two women concealed 4 branded dresses worth Rs 12,500 inside large tote bags and exited without billing. Security intercepted them at exit gate.",
        "cluster_id": None
    },
    {
        "id": "cmp-056",
        "complaint_number": "SIP/2026/00056",
        "station": "Lakadganj (demo)",
        "incident_type": "ASSAULT",
        "location": "Near Quetta Colony square, Lakadganj, Nagpur",
        "incident_datetime": "2026-10-24T21:45:00",
        "complainant_name": "Harpreet Singh Saluja",
        "complainant_phone": "9834033445",
        "raw_description": "Fight between auto driver and passenger over giving change. Driver picked up stone and damaged passenger three wheeler front glass.",
        "cluster_id": None
    },
    {
        "id": "cmp-057",
        "complaint_number": "SIP/2026/00057",
        "station": "Sadar (demo)",
        "incident_type": "CYBER_FRAUD",
        "location": "Near Sadar Police Station lane, Residency Road, Nagpur",
        "incident_datetime": "2026-10-25T10:00:00",
        "complainant_name": "Karan Ashok Mehra",
        "complainant_phone": "9834044556",
        "raw_description": "FedEx parcel narcotics extortion fraud (Digital Arrest). Received Skype video call from caller impersonating Mumbai Police Crime Branch officer. Threatened with arrest for illegal parcel sent to Taiwan. Coerced into RTGS transfer of Rs 2,50,000 for verification clearance.",
        "cluster_id": None
    },
    {
        "id": "cmp-058",
        "complaint_number": "SIP/2026/00058",
        "station": "Wardha Road (demo)",
        "incident_type": "HOUSE_BREAK_IN",
        "location": "Flat 304, Green Valley Apartments, Manish Nagar, Nagpur",
        "incident_datetime": "2026-10-25T03:00:00",
        "complainant_name": "Sanjay Madhukarrao Tijare",
        "complainant_phone": "9834055667",
        "raw_description": "Night burglary in flat while family was sleeping in master bedroom. Intruder entered through kitchen utility window, took laptop (Dell Latitude) from dining table and Rs 12,000 from purse, then escaped through main door latch.",
        "cluster_id": None
    },
    {
        "id": "cmp-059",
        "complaint_number": "SIP/2026/00059",
        "station": "Itwari (demo)",
        "incident_type": "VEHICLE_THEFT",
        "location": "Near Loha Oli, Itwari iron market, Nagpur",
        "incident_datetime": "2026-10-25T13:00:00",
        "complainant_name": "Girish Madanlal Agrawal",
        "complainant_phone": "9834066778",
        "raw_description": "Bajaj Chetak electric scooter (Blue, MH-31-FC-8812) stolen from outside iron merchant shop. Keys were inadvertently left in ignition for 15 minutes during unloading.",
        "cluster_id": None
    },
    {
        "id": "cmp-060",
        "complaint_number": "SIP/2026/00060",
        "station": "Sitabuldi (demo)",
        "incident_type": "OTHER",
        "location": "Near Kasturchand Park metro exit, Nagpur",
        "incident_datetime": "2026-10-25T11:30:00",
        "complainant_name": "Mitali Shekhar Chitale",
        "complainant_phone": "9834077889",
        "raw_description": "Accidental hit and run: White swift car hit complainant scooter from side while taking U-turn at KP ground signal and did not stop. Minor injuries on left knee and scooter bumper broken.",
        "cluster_id": None
    }
]


def build_evaluation_pairs():
    """Build ground truth clusters mapping."""
    clusters = {}
    for c in COMPLAINTS:
        cid = c.get("cluster_id")
        if cid:
            if cid not in clusters:
                clusters[cid] = []
            clusters[cid].append(c["id"])
    return {"clusters": clusters, "description": "Ground truth related complaint clusters for SIPIP Phase I evaluation"}


def main():
    target_dirs = [
        os.path.join(os.path.dirname(__file__), "..", "web", "src", "data"),
        os.path.join(os.path.dirname(__file__), "data")
    ]

    for d in target_dirs:
        os.makedirs(d, exist_ok=True)
        c_path = os.path.join(d, "synthetic_complaints.json")
        p_path = os.path.join(d, "evaluation_pairs.json")

        with open(c_path, "w", encoding="utf-8") as f:
            json.dump(COMPLAINTS, f, indent=2, ensure_ascii=False)
        print(f"Wrote {len(COMPLAINTS)} complaints to {c_path}")

        pairs = build_evaluation_pairs()
        with open(p_path, "w", encoding="utf-8") as f:
            json.dump(pairs, f, indent=2, ensure_ascii=False)
        print(f"Wrote {len(pairs['clusters'])} clusters to {p_path}")


if __name__ == "__main__":
    main()
