import { emojiMatches } from './chatEmojis';

const RECENT_KEY = 'violet-chat-gif-recent';
const RECENT_MAX = 24;

export const CHAT_GIFS = [
  {
    "file": "-_-.mp4",
    "name": "Bezovta",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Bezovta bezovta rolling eyes"
  },
  {
    "file": "@VideoToGifConverterBot(3) (1)fer.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug @VideoToGifConverterBot 3   1 fer"
  },
  {
    "file": "@VideoToGifConverterBot(5) (4).mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy @VideoToGifConverterBot 5   4"
  },
  {
    "file": "#reactiongif 😞.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry #reactiongif 😞"
  },
  {
    "file": "#reactiongif 🙄.mp4",
    "name": "Bezovta",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Bezovta bezovta rolling eyes reactiongif"
  },
  {
    "file": "🤨6.mp4",
    "name": "Hayron",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Hayron hayron hayrat surprise flushed 6"
  },
  {
    "file": "11edc.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 11edc"
  },
  {
    "file": "15.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug 15"
  },
  {
    "file": "16.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 16"
  },
  {
    "file": "2.MP4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 2"
  },
  {
    "file": "20-2.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 20 2"
  },
  {
    "file": "20-5.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 20 5"
  },
  {
    "file": "21_слеза.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry 21 слеза"
  },
  {
    "file": "21.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 21"
  },
  {
    "file": "23.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 23"
  },
  {
    "file": "26.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 26"
  },
  {
    "file": "28 (2).mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 28  2"
  },
  {
    "file": "4.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 4"
  },
  {
    "file": "440ScreenRecorderProject161 (online-video-cutter.com).mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 440ScreenRecorderProject161  online video cutter.com"
  },
  {
    "file": "444. kimmy.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug 444. kimmy"
  },
  {
    "file": "54.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 54"
  },
  {
    "file": "6.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 6"
  },
  {
    "file": "61_panic.mp4",
    "name": "Qo'rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo'rquv qorquv qoqinchli vahima scream scare panic 61 panic"
  },
  {
    "file": "63.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 63"
  },
  {
    "file": "79m.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 79m"
  },
  {
    "file": "8_рука_лицо.mp4",
    "name": "Yuz",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Yuz yuz facepalm afsus 8 рука лицо"
  },
  {
    "file": "9 (11).mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy 9  11"
  },
  {
    "file": "andy puke.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy andy puke"
  },
  {
    "file": "Angry.mp4",
    "name": "Jahli",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Jahli jahl angry mad Angry"
  },
  {
    "file": "BillsErvr.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug BillsErvr"
  },
  {
    "file": "ce.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic ce"
  },
  {
    "file": "crf27.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug crf27"
  },
  {
    "file": "D17.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug D17"
  },
  {
    "file": "D7erferv.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug D7erferv"
  },
  {
    "file": "dawq.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug dawq"
  },
  {
    "file": "despicable (70).mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic despicable  70"
  },
  {
    "file": "despicable (71).mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug despicable  71"
  },
  {
    "file": "doc_2026-12-03_18-45-36.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy doc 2026 12 03 18 45 36"
  },
  {
    "file": "doc_2026-12-03_18-47-05.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug doc 2026 12 03 18 47 05"
  },
  {
    "file": "doc_2026-12-03_18-47-11.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic doc 2026 12 03 18 47 11"
  },
  {
    "file": "doc_2026-12-03_18-47-41.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy doc 2026 12 03 18 47 41"
  },
  {
    "file": "doc_2026-12-03_18-48-56.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug doc 2026 12 03 18 48 56"
  },
  {
    "file": "doc_2026-12-03_18-49-00.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic doc 2026 12 03 18 49 00"
  },
  {
    "file": "doc_2026-12-03_18-50-37.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy doc 2026 12 03 18 50 37"
  },
  {
    "file": "Estu_KPS01_😡_SCut_H264High_BR107_C61_SP100_Q80_R1280x960_F24_AS4x3.mp4",
    "name": "Jahldor",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Jahldor jahldor ghazab angry Estu KPS01 SCut H264High BR107 C61 SP100 Q80 R1280x960 F24 AS4x3"
  },
  {
    "file": "facepalmst1-converted.mp4",
    "name": "Yuz",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Yuz yuz facepalm afsus facepalmst1 converted"
  },
  {
    "file": "final_618a6510a9e46c002993077f_237153.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug final 618a6510a9e46c002993077f 237153"
  },
  {
    "file": "final_618a7513d1d8c700442ee98e_246835.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug final 618a7513d1d8c700442ee98e 246835"
  },
  {
    "file": "fireflies-nth-14no(1).mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug fireflies nth 14no 1"
  },
  {
    "file": "firefly-2-rfrrfr.mp4",
    "name": "Hayron",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Hayron hayron hayrat surprise flushed firefly 2 rfrrfr"
  },
  {
    "file": "Flushed 1c.mp4",
    "name": "Hayron",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Hayron hayron hayrat surprise flushed Flushed 1c"
  },
  {
    "file": "Fuuu2.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug Fuuu2"
  },
  {
    "file": "g72.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug g72"
  },
  {
    "file": "g77.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic g77"
  },
  {
    "file": "gh654.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug gh654"
  },
  {
    "file": "gif 8.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug gif 8"
  },
  {
    "file": "gif10.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug gif10"
  },
  {
    "file": "gif17.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug gif17"
  },
  {
    "file": "gif19.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug gif19"
  },
  {
    "file": "gif9.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug gif9"
  },
  {
    "file": "Gravity_Falls_S02E07_Society_of_The_Blind_Eye_1080p_WEB_DL_AAC2.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic Gravity Falls S02E07 Society of The Blind Eye 1080p WEB DL AAC2"
  },
  {
    "file": "Grimace 1.mp4",
    "name": "Hayron",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Hayron hayron hayrat surprise flushed Grimace 1"
  },
  {
    "file": "Hug.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug Hug"
  },
  {
    "file": "hugo gifs17.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic hugo gifs17"
  },
  {
    "file": "IMG_2632vrv.MP4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy IMG 2632vrv"
  },
  {
    "file": "IMG_3705.MP4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic IMG 3705"
  },
  {
    "file": "IMG_6670.MP4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic IMG 6670"
  },
  {
    "file": "IMG_8276.MP4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic IMG 8276"
  },
  {
    "file": "Indah_KPS01_😨_SCut_H264High_BR128_C50_SP60_Q80_R1280x960_F24_AS4x3er.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic Indah KPS01 😨 SCut H264High BR128 C50 SP60 Q80 R1280x960 F24 AS4x3er"
  },
  {
    "file": "Index Up.mp4",
    "name": "Ishora",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Ishora ishora wave pointing Index Up"
  },
  {
    "file": "korra cry.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry korra cry"
  },
  {
    "file": "look.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic look"
  },
  {
    "file": "luca gifs18.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy luca gifs18"
  },
  {
    "file": "luca gifs7.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic luca gifs7"
  },
  {
    "file": "Miyang_OKE_CS2_😞_SCut_H264High_BR121_C50_SP90_Q80_R1280x960_F24.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry Miyang OKE CS2 😞 SCut H264High BR121 C50 SP90 Q80 R1280x960 F24"
  },
  {
    "file": "Movie_Gifs_104tv.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug Movie Gifs 104tv"
  },
  {
    "file": "Mr Beannnnnnn28-74.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy Mr Beannnnnnn28 74"
  },
  {
    "file": "nhie.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic nhie"
  },
  {
    "file": "Oh_fuck.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic Oh fuck"
  },
  {
    "file": "Peach.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic Peach"
  },
  {
    "file": "Rolling eyes 2.mp4",
    "name": "Bezovta",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Bezovta bezovta rolling eyes Rolling eyes 2"
  },
  {
    "file": "Sad 2 (1).mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry Sad 2 1"
  },
  {
    "file": "Sad 2 (2)vrf.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry Sad 2  2 vrf"
  },
  {
    "file": "Sadd.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry Sadd"
  },
  {
    "file": "Scared 6 (1).mp4",
    "name": "Qo'rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo'rquv qorquv qoqinchli vahima scream scare panic Scared 6 1"
  },
  {
    "file": "Scary8.mp4",
    "name": "Qo'rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo'rquv qorquv qoqinchli vahima scream scare panic Scary8"
  },
  {
    "file": "shgakehand.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic shgakehand"
  },
  {
    "file": "Shocked13.mp4",
    "name": "Hayron",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Hayron hayron hayrat surprise flushed Shocked13"
  },
  {
    "file": "Shutter Island2 🤦.mp4",
    "name": "Yuz",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Yuz yuz facepalm afsus Shutter Island2"
  },
  {
    "file": "Skubi.Du.2002.RUS.BDRip.XviD.AC3.-HQCLUB_97.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic Skubi.Du.2002.RUS.BDRip.XviD.AC3. HQCLUB 97"
  },
  {
    "file": "SpiderMan2002-1.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic SpiderMan2002 1"
  },
  {
    "file": "Surprise5.mp4",
    "name": "Hayron",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Hayron hayron hayrat surprise flushed Surprise5"
  },
  {
    "file": "Tom And Jerry.2021 51.07.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic Tom And Jerry.2021 51.07"
  },
  {
    "file": "tom horrified 2rfref.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic tom horrified 2rfref"
  },
  {
    "file": "tom wave hand.mp4",
    "name": "Ishora",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Ishora ishora wave pointing tom wave hand"
  },
  {
    "file": "Tongue outc.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy Tongue outc"
  },
  {
    "file": "video_2021-11-08_21-03-46.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug video 2021 11 08 21 03 46"
  },
  {
    "file": "weg9_4.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic weg9 4"
  },
  {
    "file": "WHYHIM (11)_H.264.mp4",
    "name": "Qo‘rquv",
    "cat": "fear",
    "tint": "#a78bfa",
    "q": "Qo‘rquv qorquv qoqinchli vahima scream scare panic WHYHIM  11  H.264"
  },
  {
    "file": "WHYHIM (15)_H.264.mp4",
    "name": "Reaksiya",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Reaksiya reaksiya hayron WHYHIM 15 H 264"
  },
  {
    "file": "Wolf Of25-23.mp4",
    "name": "Kulgi",
    "cat": "laugh",
    "tint": "#f5c542",
    "q": "Kulgi kulgi kulish jilmayish laugh smile joy Wolf Of25 23"
  },
  {
    "file": "YouCut_20211110_002405450_s01.mp4",
    "name": "Sevgi",
    "cat": "love",
    "tint": "#fb7185",
    "q": "Sevgi sevgi yurak busa kiss love hug YouCut 20211110 002405450 s01"
  },
  {
    "file": "Фокус_7.mp4",
    "name": "Reaksiya",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Reaksiya reaksiya hayron Фокус 7"
  },
  {
    "file": "がっかり２.mp4",
    "name": "Xafa",
    "cat": "shock",
    "tint": "#38bdf8",
    "q": "Xafa xafa yiglamoq sad cry がっかり２"
  }
];

const byFile = new Map(CHAT_GIFS.map((item) => [item.file, item]));

let gifCdn = '';

export const setChatGifCdn = (value) => {
  const next = String(value || '').trim().replace(/\/+$/, '');
  if (next && /^https?:\/\//i.test(next)) gifCdn = next;
};

export const gifId = (file) => {
  const raw = String(file || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const name = decodeURIComponent(new URL(raw).pathname.split('/').pop() || '');
      return name && /\.(mp4|mov)$/i.test(name) ? name : '';
    } catch {
      return '';
    }
  }
  if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) return '';
  return /\.(mp4|mov)$/i.test(raw) ? raw : '';
};

export const chatGifUrls = (file) => {
  const raw = String(file || '').trim();
  const name = gifId(raw);
  if (!name) return [];
  const part = encodeURIComponent(name);
  const urls = [];
  if (/^https?:\/\//i.test(raw)) urls.push(raw.split('?')[0]);
  if (gifCdn) urls.push(`${gifCdn}/chatGifs/${part}`);
  urls.push(`/Gif/${part}`);
  return [...new Set(urls)];
};

export const gifByFile = (file) => byFile.get(gifId(file) || String(file || '')) || null;

export const gifMatches = (item, query) => emojiMatches({ char: '', q: `${item.name} ${item.q}` }, query);

export const readRecentGifIds = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((file) => typeof file === 'string' && byFile.has(file)).slice(0, RECENT_MAX);
  } catch (_err) {
    return [];
  }
};

export const rememberGif = (file) => {
  const next = [file, ...readRecentGifIds().filter((item) => item !== file)].slice(0, RECENT_MAX);
  window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
};
