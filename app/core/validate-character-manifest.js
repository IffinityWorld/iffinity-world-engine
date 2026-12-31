const isObject = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isString = value =>
  typeof value === 'string' && value.trim().length > 0;

const isPositiveInteger = value =>
  Number.isInteger(value) && value > 0;

const isHexColor = value =>
  typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);

export function validateCharacterManifest(data) {
  const errors = [];

  if (!isObject(data)) {
    return { valid: false, errors: ['Karakter manifesti nesne olmalı.'] };
  }

  if (data.schemaVersion !== 1) {
    errors.push('schemaVersion 1 olmalı.');
  }

  if (!isString(data.id)) errors.push('id zorunlu.');
  if (!isString(data.name)) errors.push('name zorunlu.');
  if (!isPositiveInteger(data.version)) errors.push('version pozitif tam sayı olmalı.');
  const allowedStatuses = ['pending-reference-import', 'pending-approval', 'approved', 'rejected'];
  if (!allowedStatuses.includes(data.status)) {
    errors.push('status geçerli bir karakter onay durumu olmalı.');
  }

  if (!isObject(data.identity)) {
    errors.push('identity nesnesi zorunlu.');
  } else {
    if (!isString(data.identity.role)) {
      errors.push('identity.role zorunlu.');
    }

    const palette = data.identity.palette;
    if (!isObject(palette)) {
      errors.push('identity.palette nesnesi zorunlu.');
    } else {
      for (const [group, colors] of Object.entries(palette)) {
        if (!Array.isArray(colors) || colors.length === 0) {
          errors.push(`identity.palette.${group} boş olmayan renk dizisi olmalı.`);
          continue;
        }

        colors.forEach((color, index) => {
          if (!isHexColor(color)) {
            errors.push(`identity.palette.${group}[${index}] geçerli HEX renk olmalı.`);
          }
        });
      }
    }
  }

  if (!Array.isArray(data.references) || data.references.length !== 3) {
    errors.push('references tam olarak üç referans kaydı içermeli.');
  } else {
    const referenceIds = new Set();
    const referenceViews = new Set();
    const allowedViews = new Set(["front", "side", "back"]);

    data.references.forEach((reference, index) => {
      if (!isObject(reference)) {
        errors.push(`references[${index}] nesne olmalı.`);
        return;
      }

      if (!isString(reference.id)) {
        errors.push(`references[${index}].id zorunlu.`);
      } else if (referenceIds.has(reference.id)) {
        errors.push(`Yinelenen referans ID: ${reference.id}`);
      } else {
        referenceIds.add(reference.id);
      }

      if (!allowedViews.has(reference.view)) {
        errors.push("references[" + index + "].view front, side veya back olmalı.");
      } else if (referenceViews.has(reference.view)) {
        errors.push("Yinelenen referans görünümü: " + reference.view);
      } else {
        referenceViews.add(reference.view);
      }

      if (reference.src !== null && !isString(reference.src)) {
        errors.push(`references[${index}].src metin veya null olmalı.`);
      }

      if (typeof reference.approved !== 'boolean') {
        errors.push(`references[${index}].approved boolean olmalı.`);
      }
    });
  }

  if (!isObject(data.rig)) {
    errors.push('rig nesnesi zorunlu.');
  } else {
    if (!isString(data.rig.type)) errors.push('rig.type zorunlu.');

    const rigStatuses = ['not-rigged', 'rigged'];
    if (data.rig.status !== undefined && !rigStatuses.includes(data.rig.status)) {
      errors.push('rig.status not-rigged veya rigged olmalı.');
    }

    if (data.rig.status === 'rigged') {
      const requiredSlots = [
        'torso', 'neck', 'headBack', 'face',
        'leftUpperArm', 'rightUpperArm',
        'leftForearm', 'rightForearm',
        'leftHand', 'rightHand',
        'leftUpperLeg', 'rightUpperLeg',
        'leftLowerLeg', 'rightLowerLeg',
        'leftFoot', 'rightFoot'
      ];
      const availableSlots = new Set(
        Array.isArray(data.layers)
          ? data.layers.filter(isObject).map(layer => layer.slot)
          : []
      );
      for (const slot of requiredSlots) {
        if (!availableSlots.has(slot)) {
          errors.push(`Rigged karakterde zorunlu katman eksik: ${slot}`);
        }
      }
    }
  }

  if (!isObject(data.canvas)) {
    errors.push('canvas nesnesi zorunlu.');
  } else {
    for (const field of ['width', 'height']) {
      if (!isPositiveInteger(data.canvas[field])) {
        errors.push(`canvas.${field} pozitif tam sayı olmalı.`);
      }
    }

    if (!isString(data.canvas.origin)) {
      errors.push('canvas.origin zorunlu.');
    }
  }

  if (!Array.isArray(data.layers)) {
    errors.push('layers bir dizi olmalı.');
  } else {
    const slots = new Set();

    data.layers.forEach((layer, index) => {
      if (!isObject(layer)) {
        errors.push(`layers[${index}] nesne olmalı.`);
        return;
      }

      if (!isString(layer.slot)) {
        errors.push(`layers[${index}].slot zorunlu.`);
      } else if (slots.has(layer.slot)) {
        errors.push(`Yinelenen layer slot: ${layer.slot}`);
      } else {
        slots.add(layer.slot);
      }

      if (
        !isString(layer.src) ||
        layer.src.startsWith('/') ||
        layer.src.includes('..') ||
        layer.src.includes('\\')
      ) {
        errors.push(`layers[${index}].src güvenli göreli yol olmalı.`);
      }

      for (const field of ['width', 'height']) {
        if (!isPositiveInteger(layer[field])) {
          errors.push(`layers[${index}].${field} pozitif tam sayı olmalı.`);
        }
      }

      for (const field of ['x', 'y', 'z', 'zIndex', 'opacity']) {
        if (
          layer[field] !== undefined &&
          (typeof layer[field] !== 'number' || !Number.isFinite(layer[field]))
        ) {
          errors.push(`layers[${index}].${field} sonlu sayı olmalı.`);
        }
      }

      if (layer.opacity !== undefined && (layer.opacity < 0 || layer.opacity > 1)) {
        errors.push(`layers[${index}].opacity 0 ile 1 arasında olmalı.`);
      }

      if (layer.anchor !== undefined) {
        if (!isObject(layer.anchor)) {
          errors.push(`layers[${index}].anchor nesne olmalı.`);
        } else {
          for (const axis of ['x', 'y']) {
            if (
              typeof layer.anchor[axis] !== 'number' ||
              !Number.isFinite(layer.anchor[axis]) ||
              layer.anchor[axis] < 0 ||
              layer.anchor[axis] > 1
            ) {
              errors.push(`layers[${index}].anchor.${axis} 0 ile 1 arasında olmalı.`);
            }
          }
        }
      }
    });
  }

  if (!Array.isArray(data.animations) || !data.animations.every(isString)) {
    errors.push('animations metinlerden oluşan bir dizi olmalı.');
  }

  if (!isObject(data.attachments)) {
    errors.push('attachments nesnesi olmalı.');
  }

  if (!isObject(data.metadata)) {
    errors.push('metadata nesnesi zorunlu.');
  }

  return { valid: errors.length === 0, errors };
}
