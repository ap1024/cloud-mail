import http from '@/axios/index.js'

// 最近联系人（收件 + 发件记录汇总）
export function contactRecent(size = 200) {
    return http.get('/contact/recent', {params: {size}})
}