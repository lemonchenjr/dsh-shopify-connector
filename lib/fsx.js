/**
 * Windows 长路径支持：所有文件系统调用前加上 `\\?\` 前缀。
 *
 * Windows 的传统 API 有 260 字符上限；加上前缀后可以访问约 32,767 字符的路径。
 * 只在真正调用 fs 时转，业务里仍然用普通路径（便于 join/relative/展示）。
 */
import * as fsp from 'node:fs/promises'
import { resolve } from 'node:path'

/** 把普通路径转成 Windows 长路径形式；非 Windows 原样返回。 */
export function toFsPath(target) {
  if (process.platform !== 'win32') return target
  if (typeof target !== 'string' || target === '') return target
  if (target.startsWith('\\\\?\\')) return target
  let absolute
  try {
    absolute = resolve(target)
  } catch {
    return target
  }
  if (absolute.startsWith('\\\\')) return `\\\\?\\UNC\\${absolute.slice(2)}`
  return `\\\\?\\${absolute}`
}

const wrap = (fn) => (target, ...rest) => fn(toFsPath(target), ...rest)

export const readFile = wrap(fsp.readFile)
export const writeFile = wrap(fsp.writeFile)
export const appendFile = wrap(fsp.appendFile)
export const mkdir = wrap(fsp.mkdir)
export const readdir = wrap(fsp.readdir)
export const stat = wrap(fsp.stat)
export const rename = wrap(fsp.rename)
export const rm = wrap(fsp.rm)
export const unlink = wrap(fsp.unlink)
export const copyFile = wrap(fsp.copyFile)

export function cp(source, target, options) {
  return fsp.cp(toFsPath(source), toFsPath(target), options)
}
