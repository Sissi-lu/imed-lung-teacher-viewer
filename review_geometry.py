"""Summarize native mask coordinates without exporting any images."""
import gzip
import json
from pathlib import Path
import re

import numpy as np
from PIL import Image

from account_store import ApiError


def _region(mask):
    y, x = np.nonzero(mask)
    if not x.size:
        return None
    return {
        '像素数': int(x.size),
        '包围框': [int(x.min()), int(y.min()), int(x.max()), int(y.max())],
        '质心': [round(float(x.mean()), 2), round(float(y.mean()), 2)],
    }


def _sample(items, limit):
    if len(items) <= limit:
        return items
    return [items[i] for i in np.linspace(0, len(items) - 1, limit, dtype=int)]


def _annotation(output, store, user, cid, mode, sid, size):
    if not re.fullmatch(r'\d{8}T\d{6}\.\d{6}Z_[0-9a-f]{32}', sid):
        raise ApiError('缺少有效的标注档案')
    resource = store.resource(sid, user, 'submission')
    if resource['user_id'] != user['id']:
        raise ApiError('仅可复盘自己的标注', 403)
    folder = Path(output) / sid
    record = json.loads((folder / 'submission.json').read_text())
    if (str(record['caseId']) != cid or record['mode'] != mode
            or record['submissionId'] != sid or not record['passed']):
        raise ApiError('标注档案与练习不符')
    with Image.open(folder / 'mask.png') as image:
        if image.size != size:
            raise ApiError('标注尺寸与参考不符')
        return record, np.asarray(image.convert('L')) > 0


def _points(record, mode, gt):
    manual = mode == 'application'
    groups = record['polygons'] if manual else [g['points'] for g in record['groups']]
    # Bound the prompt even for long contours, retaining each lesion separately.
    limit = max(3, 240 // len(groups))
    result = []
    for group in groups:
        points = []
        for point in _sample(group, limit):
            x, y = point[:2]
            if not (0 <= x < gt.shape[1] and 0 <= y < gt.shape[0]):
                raise ApiError('点位超出标注范围')
            if manual:
                points.append([x, y])
            else:
                points.append([x, y, '前景' if point[2] == 1 else '背景', bool(gt[int(y), int(x)])])
        result.append({'原点数': len(group), '按顺序等距取点': points})
    return result


def summarize(result, localization, mode, output, store, user):
    meta = result['meta']
    nx, ny, nz = meta['dims']
    geo = meta['displayGeometry']
    volume = np.frombuffer(gzip.decompress(result['mask']), dtype='uint8').reshape(nz, ny, nx)
    counts = np.count_nonzero(volume.reshape(nz, -1), axis=1)
    layers = np.flatnonzero(counts)
    if not layers.size:
        return {'定位': '无有效GT，不评价定位'}

    def frame(z):
        return int(nz - z if geo['reverseZ'] else z + 1)

    peak = int(counts.argmax())
    info = {
        '坐标': '原始体素xyz从0开始，包围框为[x最小,y最小,x最大,y最大]，界面帧号从1开始',
        '尺寸xyz': [nx, ny, nz], '间距mm': meta['spacing'],
        'GT出现帧范围': sorted([frame(layers[0]), frame(layers[-1])]),
        'GT最大截面': {'帧': frame(peak), 'z': peak, '区域': _region(volume[peak])},
    }
    if mode == 'learning':
        clicks = localization.get('clicks', [])
        trajectory = []
        for i in _sample(range(len(clicks)), 100):
            index = clicks[i]['index']
            if type(index) is not int or not 0 <= index < volume.size:
                raise ApiError('定位点无效')
            z, offset = divmod(index, nx * ny)
            y, x = divmod(offset, nx)
            click = {'第几次': int(i) + 1, 'xyz': [x, y, z], '帧': frame(z),
                     '命中': bool(volume[z, y, x]), '同帧有GT': bool(counts[z])}
            if not counts[z]:
                click['最近有GT的帧'] = frame(layers[np.argmin(abs(layers - z))])
            elif not click['命中']:
                rows, cols = np.nonzero(volume[z])
                sx, sy, _ = meta['spacing']
                distances = np.hypot((cols - x) * sx, (rows - y) * sy)
                click['距同帧最近GT像素中心mm'] = round(float(distances.min()), 2)
            trajectory.append(click)
        info.update({'尝试次数': localization['attempts'], '使用提示': localization['outcome'] == 'hint',
                     '按时间顺序点击（超过100次等距采样）': trajectory,
                     '用户mask': '点选模式没有用户分割，命中或提示后显示的是GT'})
        if trajectory:
            info['最后一次点击所在帧GT'] = _region(volume[trajectory[-1]['xyz'][2]])
        return info

    record, predicted = _annotation(output, store, user, str(meta['caseId']), mode,
                                    localization.get('submissionId', ''), (nx, ny))
    z = record['sliceIndex']
    if type(z) is not int or not 0 <= z < nz:
        raise ApiError('标注帧无效')
    gt = volume[z] > 0
    info.update({
        '标注帧': frame(z), 'z': z, '同帧GT': _region(gt), '最终用户mask': _region(predicted),
        '漏画区域': _region(gt & ~predicted), '多画区域': _region(predicted & ~gt),
        '轮廓顶点[x,y]' if mode == 'application' else '提示点[x,y,类型,落在GT内]':
            _points(record, mode, gt),
        'Dice': record['dice'], '标注准确率': record['precision'], '参考覆盖率': record['recall'],
    })
    if info['同帧GT'] and info['最终用户mask']:
        delta = np.subtract(info['最终用户mask']['质心'], info['同帧GT']['质心'])
        info['用户相对GT质心偏移mm（屏幕向右、向下为正）'] = [
            round(float(delta[i] * meta['spacing'][i] * (-1 if geo[key] else 1)), 2)
            for i, key in enumerate(('flipX', 'flipY'))]
    return info
