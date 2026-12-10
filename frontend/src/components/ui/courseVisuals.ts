export type VisualAsset = {
  src: string
  alt: string
  width: number
  height: number
  caption?: string
}

export const AUTH_HERO_VISUAL: VisualAsset = {
  src: '/images/auth-hero.webp',
  alt: 'Sách học ngoại ngữ tại Lexis Academy',
  width: 960,
  height: 1100,
}

export const CAMPUS_VISUAL: VisualAsset = {
  src: '/images/campus-lexis.webp',
  alt: 'Hình ảnh minh họa không gian phòng học và hành lang cơ sở Lexis Academy',
  width: 960,
  height: 540,
  caption: 'Hình ảnh minh họa không gian cơ sở đào tạo Lexis Academy (mô hình LEXIS-01)',
}

const PROGRAM_VISUALS = {
  ielts: {
    src: '/images/program-ielts.webp',
    alt: 'Hình ảnh minh họa chương trình tiếng Anh học thuật và luyện thi IELTS',
    width: 960,
    height: 540,
  },
  toeic: {
    src: '/images/program-toeic.webp',
    alt: 'Hình ảnh minh họa chương trình tiếng Anh công sở và luyện thi TOEIC',
    width: 960,
    height: 540,
  },
  communication: {
    src: '/images/program-communication.webp',
    alt: 'Hình ảnh minh họa chương trình tiếng Anh giao tiếp thực hành',
    width: 960,
    height: 540,
  },
  kids: {
    src: '/images/program-kids.webp',
    alt: 'Hình ảnh minh họa chương trình tiếng Anh thiếu nhi và Cambridge Young Learners',
    width: 960,
    height: 540,
  },
  general: {
    src: '/images/program-general.webp',
    alt: 'Hình ảnh minh họa chương trình tiếng Anh tổng quát',
    width: 960,
    height: 540,
  },
} as const

export function getCourseVisual(input: {
  code?: string | null
  name?: string | null
  level?: string | null
}): VisualAsset {
  const haystack = `${input.code ?? ''} ${input.name ?? ''} ${input.level ?? ''}`.toLocaleLowerCase('vi-VN')

  if (haystack.includes('ielts') || haystack.includes('academic') || haystack.includes('học thuật')) {
    return PROGRAM_VISUALS.ielts
  }
  if (
    haystack.includes('toeic') ||
    haystack.includes('business') ||
    haystack.includes('công việc') ||
    haystack.includes('công sở') ||
    haystack.includes('office')
  ) {
    return PROGRAM_VISUALS.toeic
  }
  if (
    haystack.includes('kid') ||
    haystack.includes('thiếu nhi') ||
    haystack.includes('trẻ em') ||
    haystack.includes('cambridge') ||
    haystack.includes('starters') ||
    haystack.includes('movers') ||
    haystack.includes('flyers')
  ) {
    return PROGRAM_VISUALS.kids
  }
  if (
    haystack.includes('comm') ||
    haystack.includes('giao tiếp') ||
    haystack.includes('speaking') ||
    haystack.includes('phản xạ')
  ) {
    return PROGRAM_VISUALS.communication
  }

  return PROGRAM_VISUALS.general
}
