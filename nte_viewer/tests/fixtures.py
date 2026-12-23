"""Tiny original triangles for import tests. No game resources required."""
from io import BytesIO
from json import dumps
from struct import pack
from zipfile import ZipFile, ZIP_DEFLATED


def le(fmt, *values):
    return pack("<" + fmt, *values)


def glb(remote=False):
    data = bytearray()
    doc = dict(asset={"version": "2.0"}, scenes=[{"nodes": [0, 1, 2]}],
               scene=0, bufferViews=[], accessors=[])

    def attr(fmt, width, shape, *values, **limits):
        offset = len(data)
        data.extend(le(str(len(values)) + fmt, *values))
        doc["bufferViews"].append(dict(buffer=0, byteOffset=offset, byteLength=len(data) - offset))
        i = len(doc["accessors"])
        doc["accessors"].append(dict(bufferView=i, componentType=5126 if fmt == 'f' else 5121,
                                     type=shape, count=len(values) // width, **limits))
        return i

    pos = attr('f', 3, 'VEC3', -.5, 0, 0, .5, 0, 0, 0, 2, 0, min=[-.5, 0, 0], max=[.5, 2, 0])
    joints = attr('B', 4, 'VEC4', *([0] * 12))
    weights = attr('f', 4, 'VEC4', *([1, 0, 0, 0] * 3))
    delta = attr('f', 3, 'VEC3', 0, 0, 0, 0, 0, 0, .5, -.5, 0, min=[0, -.5, 0], max=[.5, 0, 0])
    times = attr('f', 1, 'SCALAR', 0, 1, 2, min=[0], max=[2])
    move = attr('f', 3, 'VEC3', 0, 0, 0, .45, 0, 0, 0, 0, 0)
    doc.update(
        nodes=[dict(name='RootJoint'), dict(mesh=0, skin=0, name='Outfit_Coat'),
               dict(mesh=1, skin=0, name='Outfit_Suit')],
        meshes=[dict(extras=dict(targetNames=['Joy']), weights=[0], primitives=[
            dict(attributes=dict(POSITION=pos, JOINTS_0=joints, WEIGHTS_0=weights),
                 targets=[dict(POSITION=delta)], material=i)]) for i in range(2)],
        skins=[dict(joints=[0])],
        materials=[dict(doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=color, metallicFactor=0))
                   for color in [[.2, .6, 1, 1], [1, .1, .2, 1]]],
        animations=[dict(name='Slide', samplers=[dict(input=times, output=move)],
                         channels=[dict(sampler=0, target=dict(node=0, path='translation'))])],
        buffers=[dict(byteLength=len(data))])
    if remote:
        doc["images"] = [dict(uri="https://example.invalid/texture.png")]
    encoded = dumps(doc).encode()
    encoded += b' ' * (-len(encoded) % 4)
    return (le('4sII', b'glTF', 2, 28 + len(encoded) + len(data)) +
            le('I4s', len(encoded), b'JSON') + encoded + le('I4s', len(data), b'BIN\0') + data)


def pmx_zip():
    def string(s):
        data = s.encode()
        return le('I', len(data)) + data
    model = le('4sf9B', b'PMX ', 2, 8, 1, 0, 1, 1, 1, 1, 1, 1)
    model += string('Triangle') * 2 + string('') * 2 + le('I', 3)
    for x, y in [(-.5, 0), (.5, 0), (0, 2)]:
        model += le('8fBBf', x, y, 0, 0, 0, -1, .5, .5, 0, 0, 1)
    model += le('I3BI', 3, 0, 1, 2, 1) + string('tex/blue.bmp')
    model += le('I', 1) + string('paint') * 2
    model += le('11fB5fbbBBB', 1, 1, 1, 1, .2, .2, .2, 5, .3, .3, .3, 1,
                0, 0, 0, 1, 1, 0, -1, 0, 1, 0) + string('') + le('I', 3)
    model += le('I', 1) + string('root') * 2 + le('3fbiH3f', 0, 0, 0, -1, 0, 30, 0, 1, 0)
    model += le('I', 1) + string('Blink') * 2 + le('BBIB3f', 2, 1, 1, 2, .5, -.5, 0)
    model += le('III', 0, 0, 0)
    texture = le('2sIHHIIiiHHIIiiII', b'BM', 58, 0, 0, 54, 40, 1, 1, 1, 24, 0, 4, 0, 0, 0, 0)
    texture += bytes([245, 130, 32, 0])
    motion = le('30s20sI', b'Vocaloid Motion Data 0002', b'Triangle', 0)
    motion += le('I', 3)
    for t, value in [(0, 0), (30, 1), (60, 0)]:
        motion += le('15sIf', b'Blink', t, value)
    motion += le('IIII', 0, 0, 0, 0)
    output = BytesIO()
    with ZipFile(output, 'w', ZIP_DEFLATED) as z:
        z.writestr('pack/model.pmx', model)
        z.writestr('pack/tex/blue.bmp', texture)
        z.writestr('pack/test.vmd', motion)
    return output.getvalue()
