import type { MetadataRoute } from "next";

/** 내부 확인용 체키 갤러리(/checky)만 크롤링에서 뺀다. 나머지는 robots.txt 가 없던 때와 같다. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/checky"] },
  };
}
