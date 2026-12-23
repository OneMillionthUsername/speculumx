import Joi from 'joi';

export class Card{
  constructor({
    id = null,
    title = '',
    subtitle = '',
    link = '',
    img_link = '',
    published = false,
    img_original = null,
  } = {})
  {
    this.id = id;
    this.title = title;
    this.subtitle = subtitle;
    this.link = link;
    this.img_link = img_link;
    this.published = published;
    // Address of an external image that was replaced, so the admin can take it back
    this.img_original = img_original;
  }

  static validate(payload = {}) {
    return cardSchema.validate(payload, { abortEarly: false, stripUnknown: true });
  }
}

export const cardSchema = Joi.object({
  id: Joi.number().integer().optional(),
  title: Joi.string().min(1).max(255).required(),
  subtitle: Joi.string().max(500).allow('', null).optional(),
  link: Joi.string().uri({ scheme: ['http', 'https'] }).required(),
  img_link: Joi.alternatives().try(
    Joi.string().uri({ scheme: ['https'] }),
    Joi.string().pattern(/^\/[^\0]+$/),
  ).required(),
  published: Joi.boolean().optional(),
  img_original: Joi.string().max(1000).allow('', null).optional(),
});