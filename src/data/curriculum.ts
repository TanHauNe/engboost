import type { VocabItem, GrammarItem, MistakeItem } from '../schemas/app.schema';

export interface SpotFixQuestion {
  wrong: string;
  options: string[];
  answer: number;
  explain: string;
}

export interface GapFillDialogueItem {
  prefix: string;
  suffix: string;
  answer: string;
}

export interface GapFillDialogue {
  wordBank: string[];
  items: GapFillDialogueItem[];
}

export interface GapFillPracticalItem {
  sentence: string;
  options: string[];
  answer: string;
  explain: string;
}

export interface SpeakingCard {
  id: string;
  tag: string;
  en: string;
  vi: string;
  bullets: string[];
  keywords: string[];
  sample: string;
}

export const CATEGORIES: readonly string[] = [
  "City Life & Đời sống",
  "Giao thông & Đi lại",
  "Công việc & IT hằng ngày",
  "Giao tiếp Hằng ngày & Small Talk",
  "Thảo luận & Phản biện",
  "Nói đơn giản & Tự nhiên hơn"
];

export const DEFAULT_VOCAB: readonly VocabItem[] = [
  {
    "id": "c1",
    "term": "commute",
    "ipa": "/kəˈmjuːt/",
    "type": "v/n",
    "category": "City Life & Đời sống",
    "meaning": "đi lại hằng ngày giữa nhà và chỗ làm",
    "example": "It takes me 15 minutes to commute to work by motorbike.",
    "note": "Dùng thay cho \"go to work every day\"."
  },
  {
    "id": "c2",
    "term": "suburbs",
    "ipa": "/ˈsʌb.ɜːbz/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "vùng ngoại ô",
    "example": "I live in central Da Nang, so I don't live in the suburbs.",
    "note": "Luôn dùng ở dạng số nhiều (in the suburbs)."
  },
  {
    "id": "c3",
    "term": "amenities",
    "ipa": "/əˈmiː.nə.tiz/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "tiện ích xung quanh (quán ăn, siêu thị, sân thể thao...)",
    "example": "The local amenities around my rented room are really convenient.",
    "note": "Từ cực hay khi mô tả nơi ở."
  },
  {
    "id": "c4",
    "term": "traffic jam",
    "ipa": "/ˈtræf.ɪk dʒæm/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "nạn kẹt xe",
    "example": "There are hardly any crazy traffic jams in Da Nang.",
    "note": "Cụm hay dùng: get stuck in a traffic jam."
  },
  {
    "id": "c5",
    "term": "crowded",
    "ipa": "/ˈkraʊ.dɪd/",
    "type": "adj",
    "category": "City Life & Đời sống",
    "meaning": "đông đúc, chật chội",
    "example": "Public buses can get really crowded during rush hour.",
    "note": "Dùng cho người/địa điểm, KHÔNG dùng cho \"traffic\"."
  },
  {
    "id": "c6",
    "term": "pollution",
    "ipa": "/pəˈluː.ʃən/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "sự ô nhiễm",
    "example": "Da Nang has much less air and noise pollution than Hanoi.",
    "note": "Danh từ không đếm được (không thêm s)."
  },
  {
    "id": "c7",
    "term": "population",
    "ipa": "/ˌpɒp.jəˈleɪ.ʃən/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "dân số",
    "example": "Da Nang has a much smaller population than Ho Chi Minh City.",
    "note": "Cụm hay dùng: a large/small population."
  },
  {
    "id": "c8",
    "term": "environment",
    "ipa": "/ɪnˈvaɪ.rən.mənt/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "môi trường sống / làm việc",
    "example": "The environment around my place feels quite green and comfortable.",
    "note": "Cụm hay dùng: living/working environment."
  },
  {
    "id": "c9",
    "term": "stimulating",
    "ipa": "/ˈstɪm.jə.leɪ.tɪŋ/",
    "type": "adj",
    "category": "City Life & Đời sống",
    "meaning": "sôi động, tạo cảm hứng, kích thích tư duy",
    "example": "Big cities offer a stimulating environment for young developers.",
    "note": "Rất tự nhiên khi khen môi trường học tập/làm việc."
  },
  {
    "id": "c10",
    "term": "glamorous",
    "ipa": "/ˈɡlæm.ər.əs/",
    "type": "adj",
    "category": "City Life & Đời sống",
    "meaning": "hào nhoáng, hấp dẫn",
    "example": "City life often looks more glamorous than living in a small town.",
    "note": "Từ vựng trọng tâm Unit 22."
  },
  {
    "id": "c11",
    "term": "materialistic",
    "ipa": "/məˌtɪə.ri.əˈlɪs.tɪk/",
    "type": "adj",
    "category": "City Life & Đời sống",
    "meaning": "thực dụng, coi trọng vật chất",
    "example": "It's okay to be a little materialistic sometimes if it motivates you.",
    "note": "Từ vựng trọng tâm Unit 22."
  },
  {
    "id": "c12",
    "term": "get things done",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "giải quyết / hoàn thành công việc hiệu quả",
    "example": "Living in the city helps me get things done faster.",
    "note": "Dùng được cho cả đời sống và công việc."
  },
  {
    "id": "c13",
    "term": "escape from a routine life",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "thoát khỏi cuộc sống lặp đi lặp lại tẻ nhạt",
    "example": "Many young people move to big cities to escape from a routine life.",
    "note": "Cụm đắt giá trong bài đọc Unit 22."
  },
  {
    "id": "c14",
    "term": "make up one's mind",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "tự mình đưa ra quyết định",
    "example": "After trying city life, we can make up our own minds about what's important.",
    "note": "Thay cho \"decide\" để câu nói tự nhiên hơn."
  },
  {
    "id": "c15",
    "term": "get drawn into",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "bị cuốn vào (một lối sống/môi trường)",
    "example": "It's easy to get drawn into a stressful lifestyle in megacities.",
    "note": "Thường dùng với ý hơi tiêu cực."
  },
  {
    "id": "c16",
    "term": "have no choice",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "không có lựa chọn nào khác",
    "example": "Many workers have no choice but to move to big cities for good jobs.",
    "note": "Cấu trúc: have no choice but to + V."
  },
  {
    "id": "c17",
    "term": "livable city",
    "ipa": "/ˈlɪv.ə.bəl/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "thành phố đáng sống",
    "example": "In my eyes, Da Nang is the most livable city in the world.",
    "note": "Anh-Mỹ: livable, Anh-Anh: liveable."
  },
  {
    "id": "c18",
    "term": "pace of life",
    "ipa": "/peɪs/",
    "type": "n",
    "category": "City Life & Đời sống",
    "meaning": "nhịp sống",
    "example": "I love the relaxed pace of life in Da Nang.",
    "note": "Dùng \"pace\" thay cho \"tempo\"."
  },
  {
    "id": "c19",
    "term": "for a little while",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "trong một lúc, một chút thôi",
    "example": "My neighbors only sing karaoke for a little while on weekends.",
    "note": "Tự nhiên hơn hẳn \"for a little time\"."
  },
  {
    "id": "c20",
    "term": "go on late into the night",
    "ipa": "",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "kéo dài đến tận đêm khuya",
    "example": "Luckily, the weekend karaoke doesn't go on late into the night.",
    "note": "Rất hữu ích khi kể chuyện hàng xóm/tiệc tùng."
  },
  {
    "id": "c21",
    "term": "disturb anyone's sleep",
    "ipa": "/dɪˈstɜːb/",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "làm phiền giấc ngủ của bất kỳ ai",
    "example": "They stop early, so it doesn't disturb anyone's sleep.",
    "note": "Trong câu phủ định dùng \"anyone's\"."
  },
  {
    "id": "c22",
    "term": "hardly any",
    "ipa": "/ˈhɑːd.li/",
    "type": "phr",
    "category": "City Life & Đời sống",
    "meaning": "hầu như không có",
    "example": "There are hardly any trees in that concrete neighborhood.",
    "note": "Mang nghĩa phủ định nên KHÔNG dùng thêm \"not\"."
  },
  {
    "id": "t1",
    "term": "public transportation",
    "ipa": "",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "giao thông công cộng",
    "example": "Affordable public transportation is essential for any modern city.",
    "note": "Không dùng \"the\" khi nói chung chung."
  },
  {
    "id": "t2",
    "term": "rush hour",
    "ipa": "/rʌʃ aʊər/",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "giờ cao điểm",
    "example": "Even during rush hour, traffic in Da Nang moves pretty smoothly.",
    "note": "Đồng nghĩa: peak hours."
  },
  {
    "id": "t3",
    "term": "get stuck in traffic",
    "ipa": "",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "bị kẹt xe",
    "example": "I hate getting stuck in traffic after a long day at work.",
    "note": "Cực kỳ thông dụng trong giao tiếp."
  },
  {
    "id": "t4",
    "term": "affordable",
    "ipa": "/əˈfɔː.də.bəl/",
    "type": "adj",
    "category": "Giao thông & Đi lại",
    "meaning": "giá cả phải chăng, vừa túi tiền",
    "example": "Buses are affordable, but they still take quite long.",
    "note": "Hay hơn và lịch sự hơn \"cheap\"."
  },
  {
    "id": "t5",
    "term": "reliable",
    "ipa": "/rɪˈlaɪ.ə.bəl/",
    "type": "adj",
    "category": "Giao thông & Đi lại",
    "meaning": "đáng tin cậy, ổn định",
    "example": "Having reliable transit options leads to less traffic congestion.",
    "note": "Dùng được cho cả giao thông, người và hệ thống IT."
  },
  {
    "id": "t6",
    "term": "run often",
    "ipa": "",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "chạy thường xuyên (xe buýt/tàu)",
    "example": "Local buses still don't run very often, so I rarely take them.",
    "note": "Cách nói cực tự nhiên cho ý \"vẫn còn ít chuyến\"."
  },
  {
    "id": "t7",
    "term": "cover a route",
    "ipa": "/ruːt/",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "phủ sóng / đi qua một tuyến đường",
    "example": "Buses don't cover every route directly between my house and the office.",
    "note": "Rất sát nghĩa khi nói về lộ trình xe buýt."
  },
  {
    "id": "t8",
    "term": "frequent stops",
    "ipa": "/ˈfriː.kwənt/",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "nhiều điểm dừng liên tục",
    "example": "Taking the bus takes longer because of frequent stops.",
    "note": "Giải thích lý do không thích đi xe buýt."
  },
  {
    "id": "t9",
    "term": "commute by motorbike",
    "ipa": "",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "đi làm bằng xe máy",
    "example": "I commute by motorbike because it gives me a lot of flexibility.",
    "note": "Dùng \"by + phương tiện\" không có mạo từ."
  },
  {
    "id": "t10",
    "term": "give it a try",
    "ipa": "",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "thử xem sao",
    "example": "If Da Nang builds a metro line, I'll definitely give it a try.",
    "note": "Tự nhiên hơn \"try it\" trong văn nói."
  },
  {
    "id": "t11",
    "term": "quality of life",
    "ipa": "",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "chất lượng cuộc sống",
    "example": "Investing in public transit improves residents' quality of life.",
    "note": "Đừng quên chữ \"of life\" ở cuối!"
  },
  {
    "id": "t12",
    "term": "safer commutes",
    "ipa": "",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "việc đi lại an toàn hơn",
    "example": "Better metro lines lead to less congestion and safer commutes.",
    "note": "Thay cho lỗi dịch \"more carefulness\"."
  },
  {
    "id": "t13",
    "term": "domestic flights",
    "ipa": "/dəˈmes.tɪk/",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "các chuyến bay nội địa",
    "example": "Domestic flights and trains connect the economies of different cities.",
    "note": "Trái nghĩa: international flights."
  },
  {
    "id": "t14",
    "term": "living costs",
    "ipa": "",
    "type": "n",
    "category": "Giao thông & Đi lại",
    "meaning": "chi phí sinh hoạt",
    "example": "Living costs in Da Nang are more reasonable than in Ho Chi Minh City.",
    "note": "Đồng nghĩa: cost of living."
  },
  {
    "id": "t15",
    "term": "book in advance",
    "ipa": "/ədˈvɑːns/",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "đặt trước (vé, phòng)",
    "example": "You should book flight tickets in advance before Tet holiday.",
    "note": "Cụm cực hay dùng khi đi du lịch/công tác."
  },
  {
    "id": "t16",
    "term": "on time",
    "ipa": "",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "đúng giờ",
    "example": "Trains are usually on time, even in bad weather.",
    "note": "Khác với \"in time\" (kịp giờ)."
  },
  {
    "id": "t17",
    "term": "get around",
    "ipa": "",
    "type": "phr v",
    "category": "Giao thông & Đi lại",
    "meaning": "đi lại, di chuyển quanh một khu vực",
    "example": "Riding a motorbike is the easiest way to get around Da Nang.",
    "note": "Dùng thay cho \"move around\" khi nói về giao thông."
  },
  {
    "id": "t18",
    "term": "a short ride away",
    "ipa": "",
    "type": "phr",
    "category": "Giao thông & Đi lại",
    "meaning": "chỉ cách một đoạn xe ngắn",
    "example": "My office and favorite coffee shops are just a short ride away.",
    "note": "Cụm nói rất mượt về khoảng cách."
  },
  {
    "id": "w1",
    "term": "get back to",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "phản hồi / liên lạc lại với ai",
    "example": "Let me check the API logs and I'll get back to you soon.",
    "note": "Câu cửa miệng khi chat Slack/Teams."
  },
  {
    "id": "w2",
    "term": "tied up",
    "ipa": "/taɪd ʌp/",
    "type": "adj",
    "category": "Công việc & IT hằng ngày",
    "meaning": "đang bận tối mắt, kẹt việc",
    "example": "Sorry, I'm a bit tied up in a meeting right now.",
    "note": "Tự nhiên hơn \"I am very busy\"."
  },
  {
    "id": "w3",
    "term": "on my plate",
    "ipa": "",
    "type": "idiom",
    "category": "Công việc & IT hằng ngày",
    "meaning": "đang có nhiều việc phải xử lý",
    "example": "I have a lot on my plate this sprint, so I need to prioritize.",
    "note": "Dùng khi muốn báo tải công việc đang cao."
  },
  {
    "id": "w4",
    "term": "on track",
    "ipa": "",
    "type": "idiom",
    "category": "Công việc & IT hằng ngày",
    "meaning": "đúng tiến độ, đúng kế hoạch",
    "example": "Good news—our frontend release is right on track for Friday.",
    "note": "Trái nghĩa: behind schedule."
  },
  {
    "id": "w5",
    "term": "wrap it up",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "kết thúc, chốt lại (cuộc họp/việc)",
    "example": "It's almost 5:30, so let's wrap it up and continue tomorrow.",
    "note": "Rất hay dùng cuối buổi họp."
  },
  {
    "id": "w6",
    "term": "touch base",
    "ipa": "",
    "type": "idiom",
    "category": "Công việc & IT hằng ngày",
    "meaning": "liên lạc nhanh để cập nhật tình hình",
    "example": "Let's touch base tomorrow morning to review the UI.",
    "note": "Cụm cực phổ biến ở công ty nước ngoài."
  },
  {
    "id": "w7",
    "term": "follow up",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "theo sát, hỏi thăm lại tiến độ",
    "example": "I'll follow up with the backend team about that bug.",
    "note": "follow up with someone on/about something."
  },
  {
    "id": "w8",
    "term": "figure out",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "tìm ra cách giải quyết / hiểu ra",
    "example": "I finally figured out why the login page was crashing.",
    "note": "Thay cho \"find out the solution\"."
  },
  {
    "id": "w9",
    "term": "sort out",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "xử lý, giải quyết cho ổn thỏa",
    "example": "Don't worry, we'll sort out the deployment issue today.",
    "note": "Rất tự nhiên khi trấn an đồng nghiệp/PM."
  },
  {
    "id": "w10",
    "term": "catch up on",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "làm bù / cập nhật lại việc bị tồn",
    "example": "I need to catch up on my emails after the holiday.",
    "note": "catch up on + việc; catch up with + người."
  },
  {
    "id": "w11",
    "term": "run into",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "vô tình gặp phải (lỗi, vấn đề)",
    "example": "I ran into a small issue while updating the Vue components.",
    "note": "Dùng báo blocker trong daily stand-up."
  },
  {
    "id": "w12",
    "term": "look into",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "xem xét, điều tra kỹ",
    "example": "Thanks for reporting that—I'll look into it right away.",
    "note": "Nghe chuyên nghiệp hơn \"I will check it\"."
  },
  {
    "id": "w13",
    "term": "keep someone updated",
    "ipa": "",
    "type": "phr",
    "category": "Công việc & IT hằng ngày",
    "meaning": "cập nhật thông tin thường xuyên cho ai",
    "example": "I'll keep you updated as soon as the build is ready.",
    "note": "Đồng nghĩa: keep someone posted."
  },
  {
    "id": "w14",
    "term": "in the loop",
    "ipa": "",
    "type": "idiom",
    "category": "Công việc & IT hằng ngày",
    "meaning": "nắm được thông tin, trong vòng cập nhật",
    "example": "Please keep me in the loop on any design changes.",
    "note": "Rất hay dùng khi CC email hoặc nhắn nhóm."
  },
  {
    "id": "w15",
    "term": "on the same page",
    "ipa": "",
    "type": "idiom",
    "category": "Công việc & IT hằng ngày",
    "meaning": "hiểu giống nhau, cùng quan điểm",
    "example": "Let's do a quick call to make sure we're on the same page.",
    "note": "Tránh hiểu nhầm requirement."
  },
  {
    "id": "w16",
    "term": "push back",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "dời lịch lại muộn hơn",
    "example": "Can we push back the meeting by 15 minutes?",
    "note": "Thay cho \"delay the meeting\"."
  },
  {
    "id": "w17",
    "term": "hand over",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "bàn giao công việc",
    "example": "I'll hand over the documentation before I take my day off.",
    "note": "Cũng có danh từ: handover."
  },
  {
    "id": "w18",
    "term": "walk through",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "hướng dẫn, trình bày từng bước",
    "example": "Could you walk me through how this API works?",
    "note": "Cực kỳ hay dùng khi onboarding hoặc demo."
  },
  {
    "id": "w19",
    "term": "double-check",
    "ipa": "",
    "type": "v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "kiểm tra kỹ lại lần nữa",
    "example": "Let me double-check the staging environment before we release.",
    "note": "Tự nhiên hơn \"check again\"."
  },
  {
    "id": "w20",
    "term": "heads-up",
    "ipa": "",
    "type": "n",
    "category": "Công việc & IT hằng ngày",
    "meaning": "thông báo trước để chuẩn bị",
    "example": "Just a quick heads-up: I will be working from home tomorrow.",
    "note": "Câu mở đầu cực lịch sự trên Slack."
  },
  {
    "id": "w21",
    "term": "make sense",
    "ipa": "",
    "type": "phr",
    "category": "Công việc & IT hằng ngày",
    "meaning": "hợp lý, dễ hiểu",
    "example": "That makes total sense. Let me update the code.",
    "note": "Hỏi lại người nghe: \"Does that make sense?\""
  },
  {
    "id": "w22",
    "term": "take a look",
    "ipa": "",
    "type": "phr",
    "category": "Công việc & IT hằng ngày",
    "meaning": "xem qua một chút",
    "example": "Could you take a quick look at my pull request?",
    "note": "Nhẹ nhàng và lịch sự hơn \"Look at this\"."
  },
  {
    "id": "w23",
    "term": "work-life balance",
    "ipa": "",
    "type": "n",
    "category": "Công việc & IT hằng ngày",
    "meaning": "sự cân bằng giữa công việc và cuộc sống",
    "example": "Living in Da Nang gives me a great work-life balance.",
    "note": "Cụm từ vàng khi phỏng vấn và thảo luận."
  },
  {
    "id": "w24",
    "term": "burn out",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "kiệt sức vì làm việc quá tải",
    "example": "Taking weekends off helps me avoid burning out.",
    "note": "Tính từ: burned out / burnt out."
  },
  {
    "id": "w25",
    "term": "land a job",
    "ipa": "",
    "type": "phr",
    "category": "Công việc & IT hằng ngày",
    "meaning": "kiếm được / trúng tuyển một công việc tốt",
    "example": "My goal is to improve my English and land a job at a global tech company.",
    "note": "Tự nhiên hơn \"get a job\" khi nói về việc ngon."
  },
  {
    "id": "w26",
    "term": "career growth",
    "ipa": "",
    "type": "n",
    "category": "Công việc & IT hằng ngày",
    "meaning": "sự phát triển sự nghiệp",
    "example": "Ho Chi Minh City offers more opportunities for career growth.",
    "note": "Dùng khi trả lời câu hỏi phỏng vấn."
  },
  {
    "id": "w27",
    "term": "handle tasks",
    "ipa": "",
    "type": "phr",
    "category": "Công việc & IT hằng ngày",
    "meaning": "xử lý các đầu việc",
    "example": "A quiet workspace helps me handle tasks more easily.",
    "note": "Rất tự nhiên trong môi trường văn phòng."
  },
  {
    "id": "w28",
    "term": "meet a deadline",
    "ipa": "",
    "type": "phr",
    "category": "Công việc & IT hằng ngày",
    "meaning": "hoàn thành đúng hạn chót",
    "example": "We worked closely together to meet the tight deadline.",
    "note": "Trái nghĩa: miss a deadline."
  },
  {
    "id": "w29",
    "term": "point out",
    "ipa": "",
    "type": "phr v",
    "category": "Công việc & IT hằng ngày",
    "meaning": "chỉ ra (một điểm quan trọng/lỗi)",
    "example": "Thanks for pointing out that edge case in the form.",
    "note": "Dùng khi review code hoặc thảo luận."
  },
  {
    "id": "w30",
    "term": "remote work",
    "ipa": "",
    "type": "n",
    "category": "Công việc & IT hằng ngày",
    "meaning": "làm việc từ xa",
    "example": "Remote work gives developers more freedom to choose where they live.",
    "note": "Trạng từ: work remotely."
  },
  {
    "id": "w31",
    "term": "hybrid work",
    "ipa": "/ˈhaɪ.brɪd/",
    "type": "n",
    "category": "Công việc & IT hằng ngày",
    "meaning": "làm việc kết hợp (văn phòng + ở nhà)",
    "example": "Many tech companies now offer hybrid work.",
    "note": "Xu hướng phổ biến ở các công ty IT."
  },
  {
    "id": "w32",
    "term": "team player",
    "ipa": "",
    "type": "n",
    "category": "Công việc & IT hằng ngày",
    "meaning": "người làm việc nhóm tốt",
    "example": "Good communication makes you a much stronger team player.",
    "note": "Cụm hay dùng khi giới thiệu bản thân."
  },
  {
    "id": "d1",
    "term": "grab a coffee",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "đi làm một ly cà phê nhanh",
    "example": "Do you want to grab a coffee after work?",
    "note": "Tự nhiên hơn \"drink coffee\" khi rủ rê."
  },
  {
    "id": "d2",
    "term": "hang out",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "đi chơi, tụ tập thư giãn",
    "example": "I usually hang out with friends or play badminton on weekends.",
    "note": "Không dùng cho lịch hẹn trang trọng."
  },
  {
    "id": "d3",
    "term": "catch up",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "gặp gỡ hỏi thăm nhau sau một thời gian",
    "example": "It's been a while! Let's catch up over coffee this weekend.",
    "note": "Rất thân thiện khi nhắn bạn bè/đồng nghiệp cũ."
  },
  {
    "id": "d4",
    "term": "run errands",
    "ipa": "/ˈer.əndz/",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "chạy việc vặt (mua đồ, gửi hàng...)",
    "example": "My motorbike makes it easy to run quick errands after work.",
    "note": "Cụm người bản xứ dùng hàng tuần."
  },
  {
    "id": "d5",
    "term": "unwind",
    "ipa": "/ʌnˈwaɪnd/",
    "type": "v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "thư giãn, xả hơi sau giờ căng thẳng",
    "example": "Going back to Quang Nam on weekends helps me unwind.",
    "note": "Đồng nghĩa mềm mại hơn \"relax\"."
  },
  {
    "id": "d6",
    "term": "clear my mind",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "giải tỏa đầu óc cho nhẹ nhàng",
    "example": "Riding along the coast at night helps me clear my mind.",
    "note": "Thay cho lỗi dịch \"relax in my mind\"."
  },
  {
    "id": "d7",
    "term": "spend time with",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "dành thời gian bên cạnh ai",
    "example": "I love spending time with my family after a long workweek.",
    "note": "Tự nhiên hơn \"meet my family\"."
  },
  {
    "id": "d8",
    "term": "take care of yourself",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "giữ gìn sức khỏe nhé",
    "example": "Please take care of yourself and get some rest!",
    "note": "Thay cho lỗi dịch \"keep your health\"."
  },
  {
    "id": "d9",
    "term": "feel better soon",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "mau khỏe lại nhé",
    "example": "No problem at all! Hope you feel better soon.",
    "note": "Đồng nghĩa: Get well soon."
  },
  {
    "id": "d10",
    "term": "no problem at all",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "không có vấn đề gì đâu / không sao cả",
    "example": "No problem at all! We can reschedule for next week.",
    "note": "Ấm áp và lịch sự hơn chỉ nói \"OK\"."
  },
  {
    "id": "d11",
    "term": "honestly / to be honest",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "thành thật mà nói",
    "example": "Honestly, I wouldn't want to choose just one.",
    "note": "Giúp câu trả lời nghe thật và có thêm 1 giây suy nghĩ."
  },
  {
    "id": "d12",
    "term": "it depends",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "còn tùy (vào tình huống)",
    "example": "It depends on the traffic lights, usually around 15 minutes.",
    "note": "Câu cứu nguy tuyệt vời khi cần thêm thời gian nghĩ."
  },
  {
    "id": "d13",
    "term": "make a difference",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "tạo ra sự khác biệt đáng kể",
    "example": "Practicing English 20 minutes a day really makes a difference.",
    "note": "Cụm hay dùng trong cả đời sống và công việc."
  },
  {
    "id": "d14",
    "term": "get used to",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "dần quen với việc gì",
    "example": "It took me a few months to get used to living away from home.",
    "note": "Theo sau là V-ing hoặc Danh từ."
  },
  {
    "id": "d15",
    "term": "look forward to",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "mong chờ điều gì",
    "example": "I'm looking forward to our next English class.",
    "note": "Lưu ý: sau \"to\" là V-ing hoặc Danh từ."
  },
  {
    "id": "d16",
    "term": "end up",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "cuối cùng lại (rơi vào kết quả nào đó)",
    "example": "I planned to stay home, but I ended up playing badminton.",
    "note": "Cấu trúc: end up + V-ing."
  },
  {
    "id": "d17",
    "term": "turn out",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "hóa ra là / kết quả là",
    "example": "The new coffee shop near my room turned out to be really nice.",
    "note": "Rất tự nhiên khi kể lại trải nghiệm."
  },
  {
    "id": "d18",
    "term": "feel like (+ V-ing)",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "có hứng / muốn làm gì đó",
    "example": "I don't feel like cooking tonight; let's eat out.",
    "note": "Đời thường hơn \"I want to...\"."
  },
  {
    "id": "d19",
    "term": "be into",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "rất thích, mê cái gì",
    "example": "I'm really into badminton and learning new tech stacks.",
    "note": "Thay cho \"I like...\" cho đỡ nhàm."
  },
  {
    "id": "d20",
    "term": "in my eyes",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "trong mắt tôi / theo góc nhìn của tôi",
    "example": "In my eyes, Da Nang is the most livable city in the world.",
    "note": "Mềm mại hơn \"In my opinion\"."
  },
  {
    "id": "d21",
    "term": "a little biased",
    "ipa": "/ˈbaɪ.əst/",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "hơi thiên vị một chút",
    "example": "I might be a little biased, but I think Da Nang has the best food.",
    "note": "Rất duyên khi khen quê hương hoặc sở thích."
  },
  {
    "id": "d22",
    "term": "keep in touch",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "giữ liên lạc nhé",
    "example": "Let's keep in touch even if I move to Ho Chi Minh City.",
    "note": "Dùng khi tạm biệt bạn bè/đồng nghiệp."
  },
  {
    "id": "d23",
    "term": "pay off",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "được đền đáp xứng đáng",
    "example": "All your daily English practice will definitely pay off.",
    "note": "Hay dùng khi nói về nỗ lực học tập/làm việc."
  },
  {
    "id": "d24",
    "term": "worth it",
    "ipa": "/wɜːθ/",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "đáng công, xứng đáng",
    "example": "The rent is slightly higher downtown, but the short commute is worth it.",
    "note": "Câu ngắn gọn cực hay dùng."
  },
  {
    "id": "d25",
    "term": "quite a while",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "khá lâu",
    "example": "Sometimes I have to wait quite a while for the bus.",
    "note": "Tự nhiên hơn \"a quite long time\"."
  },
  {
    "id": "d26",
    "term": "right nearby",
    "ipa": "",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "ngay gần đây thôi",
    "example": "There are plenty of takeaway coffee shops right nearby.",
    "note": "Ngắn gọn, dễ nhớ hơn \"fairly close by\"."
  },
  {
    "id": "d27",
    "term": "pretty smooth",
    "ipa": "/smuːð/",
    "type": "phr",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "khá trơn tru, mượt mà",
    "example": "My daily commute to the office is pretty smooth.",
    "note": "Dùng được cho cả giao thông và công việc."
  },
  {
    "id": "d28",
    "term": "switch to",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "chuyển sang dùng cái khác",
    "example": "More people might switch to public transit if metro lines improve.",
    "note": "Dùng cho công nghệ, phương tiện, thói quen."
  },
  {
    "id": "d29",
    "term": "settle down",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "ổn định cuộc sống, định cư lâu dài",
    "example": "Later on, I want to settle down in a peaceful coastal city.",
    "note": "Hay dùng khi nói về kế hoạch tương lai."
  },
  {
    "id": "d30",
    "term": "help out",
    "ipa": "",
    "type": "phr v",
    "category": "Giao tiếp Hằng ngày & Small Talk",
    "meaning": "phụ giúp một tay",
    "example": "On weekends, I go home and help out at my parents' store.",
    "note": "Thân mật, tự nhiên hơn \"assist\"."
  },
  {
    "id": "s1",
    "term": "that said",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "nói vậy nhưng... (chuyển ý lịch sự)",
    "example": "Da Nang is great. That said, HCMC has more global tech companies.",
    "note": "Cực kỳ tự nhiên thay cho \"However\"."
  },
  {
    "id": "s2",
    "term": "on the other hand",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "mặt khác",
    "example": "Big cities have more jobs; on the other hand, living costs are high.",
    "note": "Dùng khi so sánh 2 mặt của vấn đề."
  },
  {
    "id": "s3",
    "term": "in general",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "nhìn chung",
    "example": "In general, young people prefer living in big cities.",
    "note": "Đồng nghĩa: Generally speaking."
  },
  {
    "id": "s4",
    "term": "not really",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "không hẳn vậy đâu",
    "example": "Do you feel sorry for city people? — Not really, most choose to be there.",
    "note": "Lịch sự và mềm mỏng hơn nói thẳng \"No\"."
  },
  {
    "id": "s5",
    "term": "are you sure...?",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "bạn có chắc là... không?",
    "example": "Are you sure people in the countryside always have less stress?",
    "note": "Chiến lược phản biện Unit 22."
  },
  {
    "id": "s6",
    "term": "is that why...?",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "có phải đó là lý do... không?",
    "example": "Is that why so many graduates move to Ho Chi Minh City?",
    "note": "Chiến lược phản biện Unit 22."
  },
  {
    "id": "s7",
    "term": "do you think...?",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "bạn có nghĩ rằng... không?",
    "example": "Do you think remote work will become the new normal?",
    "note": "Mở rộng cuộc trò chuyện, hỏi ngược lại đối phương."
  },
  {
    "id": "s8",
    "term": "what I mean is...",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "ý của tôi là...",
    "example": "What I mean is, we should improve buses before banning motorbikes.",
    "note": "Rất hữu ích khi cần giải thích rõ hơn."
  },
  {
    "id": "s9",
    "term": "to be fair",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "công bằng mà nói",
    "example": "To be fair, city life does teach young people to be independent.",
    "note": "Thể hiện góc nhìn khách quan, chín chắn."
  },
  {
    "id": "s10",
    "term": "sorry for the inconvenience",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "xin lỗi vì sự bất tiện này",
    "example": "Sorry for the inconvenience—we are fixing the server right now.",
    "note": "Câu chuẩn khi xử lý phàn nàn/sự cố."
  },
  {
    "id": "s11",
    "term": "could you clarify...?",
    "ipa": "/ˈklær.ə.faɪ/",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "bạn có thể làm rõ thêm... được không?",
    "example": "Could you clarify the requirements for this feature?",
    "note": "Cực lịch sự khi chưa hiểu rõ yêu cầu."
  },
  {
    "id": "s12",
    "term": "pros and cons",
    "ipa": "",
    "type": "n",
    "category": "Thảo luận & Phản biện",
    "meaning": "ưu điểm và nhược điểm",
    "example": "Both city life and countryside life have their own pros and cons.",
    "note": "Ngắn gọn hơn \"advantages and disadvantages\"."
  },
  {
    "id": "s13",
    "term": "at the end of the day",
    "ipa": "",
    "type": "idiom",
    "category": "Thảo luận & Phản biện",
    "meaning": "suy cho cùng, chốt lại thì",
    "example": "At the end of the day, health and family matter most.",
    "note": "Rất hay dùng để chốt câu trả lời."
  },
  {
    "id": "s14",
    "term": "compared to",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "so với",
    "example": "Compared to Hanoi, traffic in Da Nang is much lighter.",
    "note": "Dùng đầu câu hoặc giữa câu đều mượt."
  },
  {
    "id": "s15",
    "term": "instead of",
    "ipa": "",
    "type": "phr",
    "category": "Thảo luận & Phản biện",
    "meaning": "thay vì",
    "example": "I commute by motorbike instead of taking the bus.",
    "note": "Theo sau là Danh từ hoặc V-ing."
  },
  {
    "id": "s16",
    "term": "as long as",
    "ipa": "",
    "type": "conj",
    "category": "Thảo luận & Phản biện",
    "meaning": "miễn là",
    "example": "Being a bit materialistic is fine as long as it doesn't control your life.",
    "note": "Nối câu điều kiện cực tự nhiên."
  },
  {
    "id": "n1",
    "term": "pretty close",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "khá gần",
    "example": "Everything is pretty close, so I can walk or ride there in 5 minutes.",
    "note": "Đơn giản, quen miệng hơn \"fairly close by\"."
  },
  {
    "id": "n2",
    "term": "spend a long time commuting",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "mất nhiều thời gian đi làm",
    "example": "I don't have to spend a long time commuting every day.",
    "note": "Dễ nói hơn \"deal with long commutes\"."
  },
  {
    "id": "n3",
    "term": "sit in front of the computer",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "ngồi trước máy tính",
    "example": "A short commute saves me energy after a day of sitting in front of the computer.",
    "note": "Sát nghĩa đời thường, rất dễ nhớ."
  },
  {
    "id": "n4",
    "term": "luckily",
    "ipa": "/ˈlʌk.ɪ.li/",
    "type": "adv",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "thật may mắn / may thay",
    "example": "Luckily, my daily ride to work is pretty short and smooth.",
    "note": "Gọn nhẹ thay cho câu so sánh dài dòng."
  },
  {
    "id": "n5",
    "term": "see my family",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "về thăm / gặp gỡ gia đình",
    "example": "On weekends, I ride home to see my family.",
    "note": "Thay cho \"meet my family\" (meet dùng cho gặp lần đầu/hẹn trước)."
  },
  {
    "id": "n6",
    "term": "takeaway coffee",
    "ipa": "",
    "type": "n",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "cà phê mang đi",
    "example": "There are many takeaway coffee shops near my room.",
    "note": "Viết liền \"takeaway\" (Anh-Anh) hoặc \"takeout\" (Anh-Mỹ)."
  },
  {
    "id": "n7",
    "term": "clean and fresh air",
    "ipa": "",
    "type": "n",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "không khí trong lành, sạch sẽ",
    "example": "Being near the coast keeps the air clean and fresh.",
    "note": "Thay cho lỗi dịch \"green air\"."
  },
  {
    "id": "n8",
    "term": "more easily",
    "ipa": "",
    "type": "adv",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "một cách dễ dàng hơn",
    "example": "Living in Da Nang helps me handle tasks more easily.",
    "note": "Luôn đặt \"more\" TRƯỚC trạng từ (không nói \"easily more\")."
  },
  {
    "id": "n9",
    "term": "keep me balanced",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "giữ cho tôi cân bằng",
    "example": "That weekly routine keeps me balanced.",
    "note": "Sau \"keep + O\" dùng tính từ \"balanced\", không dùng \"balance\"."
  },
  {
    "id": "n10",
    "term": "gain experience",
    "ipa": "/ɡeɪn/",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "tích lũy kinh nghiệm",
    "example": "Working in a big city helps you gain experience quickly.",
    "note": "Phân biệt: gain experience / land a job / obtain a certificate."
  },
  {
    "id": "n11",
    "term": "work (không đếm được)",
    "ipa": "",
    "type": "n",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "công việc nói chung (KHÔNG thêm s)",
    "example": "Weekends help me balance the fast pace and pressure of work.",
    "note": "Không viết \"pressure of works\"."
  },
  {
    "id": "n12",
    "term": "there are",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "có (nhiều thứ gì đó)",
    "example": "There are many coffee shops and sports courts nearby.",
    "note": "Thay cho lỗi dịch \"there have\"."
  },
  {
    "id": "n13",
    "term": "connect the economies",
    "ipa": "",
    "type": "phr",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "kết nối nền kinh tế giữa các thành phố",
    "example": "Domestic flights connect the economies of different cities.",
    "note": "Không thêm \"together\" sau động từ \"connect\"."
  },
  {
    "id": "n14",
    "term": "anyone's (trong câu phủ định)",
    "ipa": "",
    "type": "pron",
    "category": "Nói đơn giản & Tự nhiên hơn",
    "meaning": "của bất kỳ ai (dùng sau not/doesn't)",
    "example": "They finish early, so it doesn't disturb anyone's sleep.",
    "note": "Tự nhiên hơn \"everyone's\" trong câu phủ định."
  }
];

export const MISTAKES_DATA: readonly MistakeItem[] = [
  {
    "wrong": "There have many coffee shops nearby.",
    "right": "There are many coffee shops nearby.",
    "tip": "Tiếng Anh dùng \"There is / There are\" cho nghĩa \"có...\", tuyệt đối không dịch thành \"there have\"."
  },
  {
    "wrong": "The air is still green and fresh.",
    "right": "The air is still clean and fresh.",
    "tip": "\"Green\" dùng cho cây cối, môi trường sống; với không khí, dùng \"clean and fresh\"."
  },
  {
    "wrong": "Living here helps me handle tasks easily more.",
    "right": "Living here helps me handle tasks more easily.",
    "tip": "So sánh hơn của trạng từ dài luôn đặt \"more\" ĐỨNG TRƯỚC trạng từ."
  },
  {
    "wrong": "I go home to meet my family on weekends.",
    "right": "I go home to see / spend time with my family on weekends.",
    "tip": "\"Meet\" dùng cho gặp lần đầu hoặc có lịch hẹn; với người nhà quen thuộc dùng \"see\" hoặc \"spend time with\"."
  },
  {
    "wrong": "I maybe help my parents store.",
    "right": "I help my parents at their store / help out at my parents' store.",
    "tip": "Cần giới từ \"at\" và sở hữu cách để chỉ nơi làm việc của ba mẹ."
  },
  {
    "wrong": "The fast tempo and pressure of works.",
    "right": "The fast pace and pressure of work.",
    "tip": "\"Work\" (công việc nói chung) không đếm được (không thêm s), và dùng \"pace\" cho nhịp sống/công việc."
  },
  {
    "wrong": "That routine keeps me balance.",
    "right": "That routine keeps me balanced.",
    "tip": "Cấu trúc: keep + tân ngữ + tính từ (balanced), không dùng danh từ/động từ nguyên mẫu."
  },
  {
    "wrong": "It gives me time to relax in my mind.",
    "right": "It gives me time to relax my mind / clear my mind.",
    "tip": "Không dịch sát chữ \"trong tâm trí\" thành \"in my mind\"; nói thẳng \"relax/clear my mind\"."
  },
  {
    "wrong": "They only sing karaoke for a little time.",
    "right": "They only sing karaoke for a little while / for a short time.",
    "tip": "\"For a little while\" cực kỳ tự nhiên và quen miệng trong giao tiếp."
  },
  {
    "wrong": "It doesn't disturb everyone's sleep.",
    "right": "It doesn't disturb anyone's sleep.",
    "tip": "Trong câu phủ định (doesn't...), dùng \"anyone's\" tự nhiên hơn \"everyone's\"."
  },
  {
    "wrong": "Flights connect the economy of cities together.",
    "right": "Flights connect the economies of different cities.",
    "tip": "\"Connect\" đã mang nghĩa kết nối lại với nhau nên bỏ \"together\", và chia số nhiều \"economies\"."
  },
  {
    "wrong": "Reliable transit leads to more carefulness.",
    "right": "Reliable transit leads to safer commutes / greater road safety.",
    "tip": "\"Carefulness\" chỉ tính cách con người; kết quả giao thông dùng \"safer commutes\" hoặc \"road safety\"."
  },
  {
    "wrong": "Investing in transit improves the quality of residents.",
    "right": "Investing in transit improves residents' quality of life.",
    "tip": "Đừng quên chữ \"of life\", nếu không sẽ thành \"chất lượng của bản thân người dân\"."
  },
  {
    "wrong": "Ha Noi City & take away coffee shops.",
    "right": "Hanoi & takeaway coffee shops.",
    "tip": "Viết gọn \"Hanoi\" (không kèm City) và viết liền \"takeaway\" khi đứng trước danh từ."
  },
  {
    "wrong": "Please keep your health!",
    "right": "Please take care of yourself!",
    "tip": "Người bản xứ không nói \"keep your health\"; hãy dùng \"Take care\" hoặc \"Take good care of yourself\"."
  },
  {
    "wrong": "Local amenities are close, there are many shops.",
    "right": "Local amenities are close. There are many shops.",
    "tip": "Tránh nối 2 câu hoàn chỉnh chỉ bằng dấu phẩy; hãy tách bằng dấu chấm (.), \"and\", hoặc dấu gạch ngang (—)."
  }
];

export const CORE_GRAMMAR_DATA: readonly GrammarItem[] = [
  {
    "title": "1. Nguyên nhân – Hệ quả (Cause & Effect)",
    "desc": "Bộ khung giúp bạn giải thích lý do mạch lạc trong thảo luận và báo cáo công việc.",
    "rules": [
      "Because / Since + S + V: \"Since millions of people commute daily, affordable transit is essential.\"",
      "Thanks to / Because of + Danh từ: \"Thanks to its clean environment, Da Nang is very livable.\"",
      "Lead to + Danh từ: \"Reliable buses lead to less traffic congestion and safer commutes.\"",
      "So / Therefore, + S + V: \"Therefore, investing in public transit improves quality of life.\""
    ],
    "example": "Since buses still do not run very often, I prefer commuting by motorbike."
  },
  {
    "title": "2. Unless vs. Otherwise vs. If not",
    "desc": "Ba cách nói điều kiện phủ định cực kỳ gọn và hay dùng trong công việc IT.",
    "rules": [
      "Unless + S + V (Trừ khi): \"I won't relocate unless I get a great offer.\"",
      "Otherwise, + S + V (Nếu không thì): \"We need to fix this bug today; otherwise, the release will be delayed.\"",
      "If not, + S + V (Nếu không): \"Are you free at 3 PM? If not, we can move the call to tomorrow.\""
    ],
    "example": "We need to finish testing today; otherwise, we will miss the Friday deadline."
  },
  {
    "title": "3. Used to vs. Be / Get used to",
    "desc": "Phân biệt thói quen cũ trong quá khứ với việc đang/đã quen với điều gì ở hiện tại.",
    "rules": [
      "used to + V nguyên mẫu (đã từng, nay không còn): \"I used to take the bus when I was a student.\"",
      "be used to + V-ing / N (đã quen với): \"I am used to sitting in front of the computer all day.\"",
      "get used to + V-ing / N (đang dần quen với): \"It takes time to get used to living in a megacity.\""
    ],
    "example": "I am used to riding my motorbike, so my daily commute feels pretty smooth."
  },
  {
    "title": "4. Cách nói mềm mỏng & lịch sự trong công việc",
    "desc": "Giúp bạn góp ý, nhờ vả hoặc phản biện mà vẫn giữ không khí chuyên nghiệp, thân thiện.",
    "rules": [
      "Nhờ vả: \"Could you take a quick look at my PR?\" / \"Would you mind checking this?\"",
      "Báo trước: \"Just a quick heads-up, I'll be offline for an hour.\"",
      "Đưa quan điểm cá nhân: \"I might be a little biased, but...\" / \"In my eyes,...\"",
      "Chuyển ý phản biện: \"That said, bigger cities do have more tech jobs.\""
    ],
    "example": "Just a quick heads-up: I might need to push back our call by 15 minutes."
  },
  {
    "title": "5. Nối câu tự nhiên (who / which / where / that)",
    "desc": "Gộp 2 câu ngắn cho mượt mà, tránh bị cụt hoặc lặp chủ ngữ quá nhiều khi nói.",
    "rules": [
      "who (chỉ người): \"I feel sorry for commuters who spend hours stuck in traffic.\"",
      "which / that (chỉ vật/việc): \"I live in Da Nang, which has a much smaller population than Hanoi.\"",
      "where (chỉ nơi chốn): \"I want a city where I can balance work and personal life.\""
    ],
    "example": "I live in Da Nang, which is a medium-sized coastal city with great amenities."
  },
  {
    "title": "6. Danh từ không đếm được hay nhầm",
    "desc": "Những từ này KHÔNG thêm \"s\" và KHÔNG dùng \"a/an\" phía trước.",
    "rules": [
      "work (công việc), traffic (giao thông), pollution (ô nhiễm)",
      "information (thông tin), advice (lời khuyên), feedback (phản hồi)",
      "equipment (thiết bị), furniture (nội thất), news (tin tức)",
      "Muốn đếm thì thêm lượng từ: a piece of advice, a lot of work, some feedback."
    ],
    "example": "Thank you for the helpful feedback on my code!"
  }
];

export const SPOT_FIX_QUESTIONS: readonly SpotFixQuestion[] = [
  {
    "wrong": "There have many takeaway coffee shops near my room.",
    "options": [
      "There is many takeaway coffee shops near my room.",
      "There are many takeaway coffee shops near my room.",
      "There having many takeaway coffee shops near my room."
    ],
    "answer": 1,
    "explain": "Dùng \"There are\" cho danh từ số nhiều, không dịch thành \"there have\"."
  },
  {
    "wrong": "The air near the beach is still green and fresh.",
    "options": [
      "The air near the beach is still clean and fresh.",
      "The air near the beach is still greenly fresh.",
      "The air near the beach is still fresh green."
    ],
    "answer": 0,
    "explain": "Không khí dùng \"clean and fresh\", không dùng \"green air\"."
  },
  {
    "wrong": "Living in Da Nang helps me handle tasks easily more.",
    "options": [
      "Living in Da Nang helps me easily handle tasks more.",
      "Living in Da Nang helps me handle tasks more easily.",
      "Living in Da Nang helps me handle more tasks easily."
    ],
    "answer": 1,
    "explain": "So sánh hơn của trạng từ dài đặt \"more\" trước trạng từ: \"more easily\"."
  },
  {
    "wrong": "On weekends, I ride home to meet my family.",
    "options": [
      "On weekends, I ride home to spend time with my family.",
      "On weekends, I ride home to meeting my family.",
      "On weekends, I ride home to see with my family."
    ],
    "answer": 0,
    "explain": "Với người nhà quen thuộc, dùng \"see\" hoặc \"spend time with\" tự nhiên hơn \"meet\"."
  },
  {
    "wrong": "I often help my parents store on Sundays.",
    "options": [
      "I often help my parents in store on Sundays.",
      "I often help out at my parents' store on Sundays.",
      "I often help store of my parents on Sundays."
    ],
    "answer": 1,
    "explain": "Cần giới từ \"at\" và sở hữu cách: \"at my parents' store\"."
  },
  {
    "wrong": "Weekends help me balance the fast tempo of works.",
    "options": [
      "Weekends help me balance the fast pace of work.",
      "Weekends help me balance the fast pace of works.",
      "Weekends help me balance the fast tempo of work."
    ],
    "answer": 0,
    "explain": "\"Work\" không đếm được (không thêm s), và dùng \"pace\" cho nhịp độ công việc."
  },
  {
    "wrong": "That weekly routine keeps me balance.",
    "options": [
      "That weekly routine keeps me balancing.",
      "That weekly routine keeps me balanced.",
      "That weekly routine keeps balance me."
    ],
    "answer": 1,
    "explain": "Cấu trúc: keep + O + tính từ (balanced)."
  },
  {
    "wrong": "Going to the countryside helps me relax in my mind.",
    "options": [
      "Going to the countryside helps me clear my mind.",
      "Going to the countryside helps me relax into my mind.",
      "Going to the countryside helps me relaxing in mind."
    ],
    "answer": 0,
    "explain": "Nói trực tiếp \"relax my mind\" hoặc \"clear my mind\", không thêm \"in\"."
  },
  {
    "wrong": "They only sing karaoke for a little time.",
    "options": [
      "They only sing karaoke in a little while.",
      "They only sing karaoke for a little while.",
      "They only sing karaoke on a short time."
    ],
    "answer": 1,
    "explain": "\"For a little while\" tự nhiên và quen miệng hơn hẳn."
  },
  {
    "wrong": "They finish early, so it doesn't disturb everyone's sleep.",
    "options": [
      "They finish early, so it doesn't disturb anyone's sleep.",
      "They finish early, so it doesn't disturb no one's sleep.",
      "They finish early, so it doesn't disturb someone's sleep."
    ],
    "answer": 0,
    "explain": "Trong câu phủ định, dùng \"anyone's\" tự nhiên hơn \"everyone's\"."
  },
  {
    "wrong": "Domestic flights connect the economy of cities together.",
    "options": [
      "Domestic flights connect the economies of different cities.",
      "Domestic flights connect together the economies of cities.",
      "Domestic flights connect the economy of different cities."
    ],
    "answer": 0,
    "explain": "Bỏ \"together\" sau \"connect\" và chia số nhiều \"economies\"."
  },
  {
    "wrong": "Reliable transit options lead to more carefulness.",
    "options": [
      "Reliable transit options lead to more careful.",
      "Reliable transit options lead to safer commutes.",
      "Reliable transit options lead to carefulness road."
    ],
    "answer": 1,
    "explain": "Dùng \"safer commutes\" hoặc \"greater road safety\" cho kết quả giao thông."
  },
  {
    "wrong": "Investing in metro lines improves the quality of residents.",
    "options": [
      "Investing in metro lines improves residents' quality of life.",
      "Investing in metro lines improves the quality living of residents.",
      "Investing in metro lines improves resident quality."
    ],
    "answer": 0,
    "explain": "Cần có \"quality of life\" (chất lượng cuộc sống)."
  },
  {
    "wrong": "Ha Noi City has a lot of take away coffee shops.",
    "options": [
      "Hanoi has a lot of takeaway coffee shops.",
      "Hanoi City has a lot of take-away coffee shops.",
      "Ha Noi has a lot of take away coffee shops."
    ],
    "answer": 0,
    "explain": "Viết gọn \"Hanoi\" (không kèm City) và viết liền \"takeaway\"."
  },
  {
    "wrong": "No problem! Please keep your health and rest.",
    "options": [
      "No problem! Please take care of yourself and get some rest.",
      "No problem! Please keep healthy yourself and rest.",
      "No problem! Please care your health and rest."
    ],
    "answer": 0,
    "explain": "Người bản xứ dùng \"take care of yourself\" thay vì \"keep your health\"."
  },
  {
    "wrong": "Local amenities are close, there are many shops nearby.",
    "options": [
      "Local amenities are close. There are many shops nearby.",
      "Local amenities are close, so there have many shops nearby.",
      "Local amenities are close, having many shops nearby."
    ],
    "answer": 0,
    "explain": "Tách 2 mệnh đề độc lập bằng dấu chấm để tránh lỗi Comma Splice."
  }
];

export const GAP_FILL_DIALOGUE: GapFillDialogue = {
  "wordBank": [
    "suburbs",
    "commute",
    "traffic jam",
    "crowded",
    "environment",
    "amenities",
    "population",
    "stimulating"
  ],
  "items": [
    {
      "prefix": "Christina: I live in the ",
      "suffix": " of a large city.",
      "answer": "suburbs"
    },
    {
      "prefix": "If I'm lucky it only takes twenty minutes to ",
      "suffix": " to work,",
      "answer": "commute"
    },
    {
      "prefix": "but when there's a ",
      "suffix": " it can take up to two hours!",
      "answer": "traffic jam"
    },
    {
      "prefix": "So I go by train, but it's often difficult to get a seat because the train is so ",
      "suffix": ".",
      "answer": "crowded"
    },
    {
      "prefix": "Manosh: I live in a city, too, and the ",
      "suffix": " around my house is not very good. Everything's made of concrete!",
      "answer": "environment"
    },
    {
      "prefix": "But the local ",
      "suffix": " are good. There are a lot of good shops, and there's a gym nearby.",
      "answer": "amenities"
    },
    {
      "prefix": "Christina: Even though it has such a large ",
      "suffix": ",",
      "answer": "population"
    },
    {
      "prefix": "and there are many ",
      "suffix": " things to do, I feel much lonelier than I did when I lived in a small town.",
      "answer": "stimulating"
    }
  ]
};

export const GAP_FILL_PRACTICAL: readonly GapFillPracticalItem[] = [
  {
    "sentence": "Sorry, I'm a bit ___ in a meeting right now. I'll call you back.",
    "options": [
      "tied up",
      "on track",
      "crowded"
    ],
    "answer": "tied up",
    "explain": "tied up = đang bận tối mắt, kẹt việc."
  },
  {
    "sentence": "Good news—our frontend release is right ___ for Friday.",
    "options": [
      "on my plate",
      "on track",
      "in the loop"
    ],
    "answer": "on track",
    "explain": "on track = đúng tiến độ."
  },
  {
    "sentence": "Let me check the logs and I'll ___ to you this afternoon.",
    "options": [
      "get back",
      "wrap up",
      "push back"
    ],
    "answer": "get back",
    "explain": "get back to someone = phản hồi lại cho ai."
  },
  {
    "sentence": "Just a quick ___: I will be working from home tomorrow.",
    "options": [
      "heads-up",
      "deadline",
      "commute"
    ],
    "answer": "heads-up",
    "explain": "heads-up = thông báo trước để mọi người biết."
  },
  {
    "sentence": "I finally ___ why the login button was not working.",
    "options": [
      "figured out",
      "hung out",
      "ran into"
    ],
    "answer": "figured out",
    "explain": "figure out = tìm ra cách giải quyết / hiểu ra."
  },
  {
    "sentence": "Public buses in Da Nang still don't ___ very often.",
    "options": [
      "run",
      "drive",
      "go"
    ],
    "answer": "run",
    "explain": "Xe buýt/tàu chạy thường xuyên dùng động từ \"run\"."
  },
  {
    "sentence": "Riding my motorbike makes it easy to ___ right after work.",
    "options": [
      "get things done",
      "make up my mind",
      "burn out"
    ],
    "answer": "get things done",
    "explain": "get things done = giải quyết các việc hiệu quả."
  },
  {
    "sentence": "It's been a while! Let's ___ over coffee this weekend.",
    "options": [
      "catch up",
      "sort out",
      "hand over"
    ],
    "answer": "catch up",
    "explain": "catch up = gặp gỡ hỏi thăm nhau sau một thời gian."
  },
  {
    "sentence": "Experiencing city life helps us ___ about what truly matters.",
    "options": [
      "make up our own minds",
      "clear our minds",
      "have no choice"
    ],
    "answer": "make up our own minds",
    "explain": "make up one's mind = tự mình đưa ra quyết định."
  },
  {
    "sentence": "Da Nang is great. ___, Ho Chi Minh City has more global tech companies.",
    "options": [
      "That said",
      "As long as",
      "Instead of"
    ],
    "answer": "That said",
    "explain": "That said = Nói vậy nhưng... (chuyển ý tự nhiên)."
  },
  {
    "sentence": "We need to fix this bug today; ___, the release will be delayed.",
    "options": [
      "unless",
      "otherwise",
      "if not"
    ],
    "answer": "otherwise",
    "explain": "otherwise = nếu không thì (nối 2 mệnh đề độc lập)."
  },
  {
    "sentence": "My goal is to improve my English and ___ at a global tech company.",
    "options": [
      "land a job",
      "gain a job",
      "meet a job"
    ],
    "answer": "land a job",
    "explain": "land a job = trúng tuyển / kiếm được một công việc tốt."
  }
];

export const SPEAKING_CARDS: readonly SpeakingCard[] = [
  {
    "id": "sp1",
    "tag": "City Life • Pic 1",
    "en": "Do you live in the suburbs of a large city?",
    "vi": "Bạn có sống ở vùng ngoại ô của một thành phố lớn không?",
    "bullets": [
      "Không, sống ở khu trung tâm Đà Nẵng (dân số nhỏ hơn TP.HCM/Hà Nội).",
      "Mọi thứ khá gần (pretty close) nên không phải đi làm xa.",
      "Hơi thiên vị một chút, nhưng Đà Nẵng là thành phố đáng sống nhất thế giới."
    ],
    "keywords": [
      "central area",
      "smaller population",
      "pretty close",
      "suburbs",
      "most livable city"
    ],
    "sample": "No, I don't. I live in a central area of Da Nang, which has a much smaller population than massive cities like Ho Chi Minh City or Hanoi. Everything is pretty close—my workplace, grocery stores, and coffee shops are just a short ride away—so I don't have to live in the suburbs and spend a long time commuting every day. I might be a little biased, but in my eyes, Da Nang is the most livable city in the world thanks to its clean environment, friendly locals, and relaxed pace of life."
  },
  {
    "id": "sp2",
    "tag": "City Life • Pic 1",
    "en": "How long does it take you to commute from your house to your workplace?",
    "vi": "Bạn mất bao lâu để đi làm từ nhà đến chỗ làm?",
    "bullets": [
      "Thường mất khoảng 15–20 phút tùy đèn đỏ.",
      "Thật may mắn (luckily) vì đường ngắn và giờ cao điểm vẫn đi mượt.",
      "Tiết kiệm năng lượng sau một ngày ngồi trước máy tính để tối học tiếng Anh / đánh cầu lông."
    ],
    "keywords": [
      "15 to 20 minutes",
      "luckily",
      "rush hour",
      "sitting in front of the computer",
      "saves me energy"
    ],
    "sample": "It usually takes me about 15 to 20 minutes to commute from my place to the office, depending on the traffic lights. Luckily, my daily ride is pretty short and comfortable. Even during rush hour, the roads here usually keep moving smoothly. Having a short commute also saves me a lot of energy after a day of sitting in front of the computer, so I still feel fresh enough to study English or play badminton in the evening."
  },
  {
    "id": "sp3",
    "tag": "City Life • Pic 1",
    "en": "Do you often take the metro or bus to work? Why or why not?",
    "vi": "Bạn có thường đi tàu điện ngầm hay xe buýt đi làm không?",
    "bullets": [
      "Hiếm khi đi xe buýt, Đà Nẵng chưa có metro.",
      "Xe buýt rẻ nhưng vẫn còn ít chuyến (don't run very often), hay dừng và đông giờ cao điểm.",
      "Đi xe máy linh hoạt, dễ giải quyết việc sau giờ làm; tương lai có metro sẽ thử."
    ],
    "keywords": [
      "don't run very often",
      "crowded",
      "frequent stops",
      "get things done",
      "give it a try"
    ],
    "sample": "No, I rarely take the bus, and Da Nang doesn't have a metro system yet. While public buses are affordable, they still don't run very often, can get crowded during peak hours, and take longer because of frequent stops. Riding my own motorbike gives me much more flexibility to get things done right after work, like running errands or heading straight to the badminton court. That said, if Da Nang builds a reliable metro line in the future, I'll definitely give it a try."
  },
  {
    "id": "sp4",
    "tag": "City Life • Pic 1",
    "en": "What is the atmosphere like around your house?",
    "vi": "Không khí và môi trường xung quanh nhà bạn như thế nào?",
    "bullets": [
      "Khá xanh và dễ chịu, ít ô nhiễm hơn Hà Nội/TP.HCM, gần biển có gió mát.",
      "Tiện ích gần: nhiều quán cà phê mang đi (takeaway), quán ăn, sân thể thao.",
      "Cuối tuần hàng xóm hay hát karaoke nhưng chỉ hát một chút (for a little while), không ảnh hưởng giấc ngủ."
    ],
    "keywords": [
      "environment",
      "local amenities",
      "takeaway coffee shops",
      "for a little while",
      "disturb anyone's sleep"
    ],
    "sample": "The environment around my place feels quite green and comfortable. There is much less air and noise pollution compared to bigger cities like Hanoi or Ho Chi Minh City, and the coast brings a cool sea breeze in the evenings. The local amenities are also really close. There are many takeaway coffee shops, Vietnamese restaurants, convenience stores, and sports courts just minutes away. Sometimes it gets a bit noisy in the evening because the neighbors around my rented room often sing karaoke on weekends. However, it's totally fine because they only do it for a little while and don't go on late into the night, so it doesn't disturb anyone's sleep."
  },
  {
    "id": "sp5",
    "tag": "City Life • Pic 1",
    "en": "Do you prefer to live in the city or in the countryside? Why?",
    "vi": "Bạn thích sống ở thành phố hay nông thôn hơn? Tại sao?",
    "bullets": [
      "Thích kết hợp cả hai (a mix of both).",
      "Thứ 2–Thứ 6 ở Đà Nẵng: dễ đi làm, môi trường tốt cho developer, nhiều tiện ích.",
      "Cuối tuần về Quảng Nam: thoát phố đông, thăm gia đình, phụ tiệm ba mẹ → giữ cân bằng."
    ],
    "keywords": [
      "mix of both",
      "handle tasks more easily",
      "crowded streets",
      "spend time with my family",
      "keeps me balanced"
    ],
    "sample": "Honestly, I wouldn't want to choose just one—I prefer having a mix of both. From Monday to Friday, living in a city like Da Nang helps me commute to work and handle tasks more easily, gives me a good environment for my career as a developer, and keeps modern amenities right nearby. Then on weekends, riding back to my family's home in Quang Nam lets me escape the crowded streets, enjoy fresh air and open space, spend time with my family, and maybe help out at my parents' store. That routine keeps me balanced."
  },
  {
    "id": "sp6",
    "tag": "City Life • Pic 2",
    "en": "Why do so many people want to live in big cities?",
    "vi": "Tại sao nhiều người muốn sống ở các thành phố lớn?",
    "bullets": [
      "Lý do chính: nhiều cơ hội việc làm, lương cao hơn và phát triển sự nghiệp nhanh.",
      "Môi trường sôi động (stimulating), nhiều tiện ích hiện đại.",
      "Với người trẻ: cơ hội thoát khỏi nhịp sống lặp đi lặp lại (escape from a routine life)."
    ],
    "keywords": [
      "large population",
      "career growth",
      "stimulating",
      "modern amenities",
      "escape from a routine life"
    ],
    "sample": "Big cities attract a large population mainly because they offer far more job opportunities, higher salaries, and faster career growth than small towns. Beyond work, cities provide a stimulating environment and modern amenities like good hospitals and universities. For young people, cities also offer a chance to escape from a routine life to something more exciting."
  },
  {
    "id": "sp7",
    "tag": "City Life • Pic 2",
    "en": "Is it OK to be materialistic sometimes?",
    "vi": "Đôi khi sống hơi thực dụng một chút có ổn không?",
    "bullets": [
      "Hoàn toàn bình thường miễn là (as long as) nó không chi phối cuộc sống.",
      "Muốn nhà đẹp, đồ công nghệ tốt có thể tạo động lực làm việc chăm chỉ.",
      "Chỉ thành vấn đề khi bị cuốn vào lối sống nông cạn; trải nghiệm giúp ta tự quyết định."
    ],
    "keywords": [
      "materialistic",
      "as long as",
      "get drawn into",
      "make up our own minds",
      "at the end of the day"
    ],
    "sample": "I think it's completely normal to be a little materialistic sometimes, as long as it doesn't control your life. Wanting a comfortable apartment or reliable tech gear can actually motivate you to work harder. It only becomes a problem when people get drawn into a shallow lifestyle. Experiencing that phase while we're young helps us make up our own minds, because at the end of the day, health and family matter most."
  },
  {
    "id": "sp8",
    "tag": "Transportation",
    "en": "What kinds of transportation are absolutely necessary? Why?",
    "vi": "Những loại hình giao thông nào là thực sự cần thiết? Tại sao?",
    "bullets": [
      "Giao thông công cộng giá phải chăng (metro, xe buýt) là thiết yếu cho đô thị hiện đại.",
      "Giúp giảm kẹt xe, đi lại an toàn hơn (safer commutes) và giảm chi phí sống.",
      "Đường dài: chuyến bay nội địa & tàu hỏa kết nối nền kinh tế giữa các thành phố."
    ],
    "keywords": [
      "affordable public transportation",
      "reliable transit options",
      "safer commutes",
      "domestic flights",
      "quality of life"
    ],
    "sample": "I think affordable public transportation, like metro lines or city buses, is essential for any modern city. Since millions of people need to go to work and school daily, having reliable transit options leads to less traffic congestion, safer commutes, and lower living costs. For longer distances, domestic flights and trains are very important because they connect the economies of different cities. Therefore, investing in them helps improve residents' quality of life."
  },
  {
    "id": "sp9",
    "tag": "Workplace • Small Talk",
    "en": "How's your week going so far? Anything exciting planned for the weekend?",
    "vi": "Tuần này của bạn thế nào? Cuối tuần có kế hoạch gì thú vị không?",
    "bullets": [
      "Khá bận (a lot on my plate) với vài task frontend nhưng vẫn đúng tiến độ (on track).",
      "Tối nay định đi đánh cầu lông để xả hơi (unwind).",
      "Cuối tuần về Quảng Nam thăm gia đình và nạp lại năng lượng."
    ],
    "keywords": [
      "on my plate",
      "on track",
      "unwind",
      "spend time with my family",
      "clear my mind"
    ],
    "sample": "It's been pretty busy! I have a lot on my plate with some frontend tasks this sprint, but luckily everything is still on track. Tonight I'm planning to play badminton to unwind after work. For the weekend, I'll probably ride back to Quang Nam to spend time with my family and clear my mind. How about you?"
  },
  {
    "id": "sp10",
    "tag": "Workplace • Stand-up",
    "en": "Can you give us a quick update on your current task?",
    "vi": "Bạn có thể cập nhật nhanh tiến độ công việc hiện tại được không?",
    "bullets": [
      "Hôm qua đã xử lý xong phần UI và tìm ra (figured out) nguyên nhân lỗi API.",
      "Hôm nay đang kiểm tra kỹ lại (double-check) trên staging; không có blocker lớn.",
      "Sẽ cập nhật tiếp (keep everyone updated) sau khi deploy xong."
    ],
    "keywords": [
      "figured out",
      "on track",
      "double-check",
      "run into",
      "keep everyone updated"
    ],
    "sample": "Sure! Yesterday I finished updating the main UI components and finally figured out why the form was throwing an error. Today I'm going to double-check everything on the staging environment. I haven't run into any major blockers, so we're right on track for the Friday release. I'll keep everyone updated once it's ready for review."
  }
];

export const GEMINI_PROMPT_TEMPLATE: string = "Hãy trích xuất các từ vựng, điểm ngữ pháp và lỗi sai thực tế, tự nhiên nhất (dùng cho giao tiếp hàng ngày & công việc IT, tránh từ quá học thuật) từ buổi học này thành 1 khối JSON duy nhất đúng cấu trúc sau cho ứng dụng EngBoost:\n\n{\n  \"vocab\": [\n    {\n      \"word\": \"từ hoặc cụm từ tiếng Anh\",\n      \"phonetic\": \"/phiên âm IPA/\",\n      \"pos\": \"v / n / adj / phr.v\",\n      \"meaning\": \"nghĩa tiếng Việt ngắn gọn\",\n      \"example\": \"1 câu ví dụ tự nhiên hàng ngày/công việc\",\n      \"topic\": \"Công việc & IT hằng ngày\"\n    }\n  ],\n  \"grammar\": [\n    {\n      \"title\": \"Tên điểm ngữ pháp ngắn gọn\",\n      \"tag\": \"Giao tiếp hàng ngày\",\n      \"summary\": \"Tóm tắt 1 câu công dụng thực tế\",\n      \"rules\": [\n        { \"pattern\": \"Cấu trúc / cụm từ\", \"explanation\": \"giải thích ngắn\", \"example\": \"Ví dụ tự nhiên\" }\n      ],\n      \"tip\": \"Mẹo nhớ nhanh\"\n    }\n  ],\n  \"mistakes\": [\n    {\n      \"wrong\": \"Câu tiếng Anh hay dịch sai từ tiếng Việt\",\n      \"right\": \"Câu sửa lại tự nhiên chuẩn bản xứ\",\n      \"reason\": \"Giải thích ngắn gọn lý do\",\n      \"category\": \"Giao tiếp\"\n    }\n  ]\n}\n\nChỉ trả về JSON hợp lệ trong khối code ```json ... ```.";

export const SAMPLE_GEMINI_JSON: string = "Dưới đây là tổng hợp các cụm từ, ngữ pháp và lỗi sai thực tế từ buổi học hôm nay:\n\n```json\n{\n  \"vocab\": [\n    {\n      \"word\": \"circle back\",\n      \"phonetic\": \"/ˈsɜːr.kəl bæk/\",\n      \"pos\": \"phr.v\",\n      \"meaning\": \"quay lại bàn tiếp vấn đề này sau\",\n      \"example\": \"Let's circle back to the API design after lunch.\",\n      \"topic\": \"Công việc & IT hằng ngày\"\n    },\n    {\n      \"word\": \"straightforward\",\n      \"phonetic\": \"/ˌstreɪtˈfɔːr.wərd/\",\n      \"pos\": \"adj\",\n      \"meaning\": \"đơn giản, dễ hiểu, không rườm rà\",\n      \"example\": \"The new onboarding guide is really straightforward.\",\n      \"topic\": \"Công việc & IT hằng ngày\"\n    }\n  ],\n  \"grammar\": [\n    {\n      \"title\": \"Phân biệt 'in time' và 'on time'\",\n      \"tag\": \"Giao tiếp hàng ngày\",\n      \"summary\": \"Dùng đúng để nói về việc kịp giờ hay đúng giờ chuẩn xác.\",\n      \"rules\": [\n        { \"pattern\": \"on time\", \"explanation\": \"đúng giờ theo lịch hẹn/quy định\", \"example\": \"The stand-up meeting always starts on time at 9 a.m.\" },\n        { \"pattern\": \"in time (for sth / to do sth)\", \"explanation\": \"vừa kịp lúc, trước khi quá muộn\", \"example\": \"I got home just in time before it started raining.\" }\n      ],\n      \"tip\": \"Mẹo: On time = chuẩn đồng hồ; In time = kịp trước deadline/sự cố.\"\n    }\n  ],\n  \"mistakes\": [\n    {\n      \"wrong\": \"I very like playing badminton.\",\n      \"right\": \"I really like playing badminton.\",\n      \"reason\": \"Không dùng 'very' trực tiếp trước động từ thường; dùng 'really' hoặc thêm 'very much' ở cuối câu.\",\n      \"category\": \"Giao tiếp\"\n    }\n  ]\n}\n```";
